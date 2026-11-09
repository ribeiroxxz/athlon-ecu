import { join } from 'node:path';
import { GENERIC_PROFILE } from '../shared/defaults';
import { parseConfig, parseProfiles } from '../shared/config';
import { EVENTS, LOCK_STATE, type RpcResponse, type VehicleProfile } from '../shared/types';
import { Database } from './repositories/Database';
import { JsonStorage } from './repositories/JsonStorage';
import { OxmysqlStorage, type SqlQuery, type SqlTransaction } from './repositories/OxmysqlStorage';
import { envelope, identifier, integer } from './security/InputValidator';
import { RateLimiter } from './security/RateLimiter';
import type { Actor } from './security/PermissionValidator';
import { EcuService } from './services/EcuService';
import { VehicleOwnershipService } from './services/VehicleOwnershipService';
import { createFrameworkBridge } from './integrations/FrameworkAdapter';
import { gameThread } from './runtime/GameThread';

const resource = GetCurrentResourceName();
const cfxExports = globalThis.exports;
const resourcePath = GetResourcePath(resource);
const config = parseConfig(JSON.parse(LoadResourceFile(resource, 'config/config.json')));
const profiles = parseProfiles(JSON.parse(LoadResourceFile(resource, 'config/vehicles.json')));
const profileHashes = new Map(profiles.map(profile => [(profile.hash ?? GetHashKey(profile.model)) >>> 0, profile]));
function profileFor(hash: number): VehicleProfile {
  const profile = profileHashes.get(hash >>> 0);
  if (profile) return profile;
  if (config.allowGeneric) return { ...GENERIC_PROFILE, model: `generic_${hash >>> 0}`, hash: hash >>> 0 };
  throw new Error('Modelo não cadastrado para a ECU.');
}
const sql: SqlQuery = async <T>(query: string, parameters: unknown[]): Promise<T> => {
  const result = await gameThread(() => {
    if (GetResourceState('oxmysql') !== 'started') throw new Error('Inicie oxmysql antes de athlon_ecu.');
    return cfxExports.oxmysql.query_async(query, parameters) as Promise<T>;
  });
  return result;
};
const sqlTransaction: SqlTransaction = async queries => {
  return await gameThread(() => cfxExports.oxmysql.transaction_async(queries) as Promise<boolean>);
};
const license = (sourceId: number): string => {
  const value = GetPlayerIdentifierByType(String(sourceId), 'license');
  if (!value) throw new Error('Identificador de proprietário indisponível.');
  return value;
};
const framework = createFrameworkBridge(config.framework, name => cfxExports[name] as Record<string, (...args: unknown[]) => unknown>, license, sql);
const storage = config.persistence === 'oxmysql' ? new OxmysqlStorage(sql, sqlTransaction) : new JsonStorage(join(resourcePath, 'data', 'ecu.json'));
const database = new Database(storage);
const ownership = new VehicleOwnershipService(database);
const limiter = new RateLimiter();
const epochs = new Map<number, number>();
const subscribers = new Map<number, number>();
const sentRevisions = new Map<number, string>();
const pending = new Map<number, number>();
const seen = new Map<number, Map<string, number>>();
let ready = false;

function actorFor(sourceId: number, netId: number): Actor {
  integer(sourceId, 'Jogador', 1, 65535);
  integer(netId, 'Veículo', 1, 65535);
  const entity = NetworkGetEntityFromNetworkId(netId);
  const ped = GetPlayerPed(String(sourceId));
  if (!ped || !entity || !DoesEntityExist(entity) || GetEntityType(entity) !== 2 || GetVehicleType(entity) !== 'bike') throw new Error('Entre em uma motocicleta válida.');
  if (GetVehiclePedIsIn(ped, false) !== entity || GetPedInVehicleSeat(entity, -1) !== ped || GetPlayerRoutingBucket(String(sourceId)) !== GetEntityRoutingBucket(entity)) throw new Error('Você precisa estar pilotando esta motocicleta.');
  const modelHash = GetEntityModel(entity) >>> 0;
  profileFor(modelHash);
  return { source: sourceId, identifier: framework.playerIdentifier(sourceId), netId, entity, modelHash,
    plate: GetVehicleNumberPlateText(entity).trim().toUpperCase(), token: `${sourceId}:${epochs.get(sourceId) ?? 0}`,
    configureAce: IsPlayerAceAllowed(String(sourceId), config.configureAce), admin: IsPlayerAceAllowed(String(sourceId), config.adminAce) };
}
const service = new EcuService(database, ownership, config, profileFor, async actor => {
  await gameThread(() => {
    const current = actorFor(actor.source, actor.netId);
    if (current.token !== actor.token || current.identifier !== actor.identifier || current.entity !== actor.entity || current.modelHash !== actor.modelHash || current.plate !== actor.plate) throw new Error('A sessão do veículo mudou. Reconecte a ECU.');
    actor.configureAce = current.configureAce;
    actor.admin = current.admin;
  });
});
function publish(netId: number): void {
  const binding = ownership.getBindings().find(([id]) => id === netId)?.[1];
  if (!binding || !DoesEntityExist(binding.entity)) return;
  const record = database.read(state => state.vehicles[binding.id]);
  if (!record) return;
  if (Entity(binding.entity).state[LOCK_STATE] !== record.locked) Entity(binding.entity).state.set(LOCK_STATE, record.locked, true);
  const driver = GetPedInVehicleSeat(binding.entity, -1);
  if (driver) {
    const player = NetworkGetEntityOwner(driver);
    if (player > 0 && GetPlayerPed(String(player)) === driver) emitNet('athlon_ecu:lock', player, { netId, vehicleId: record.id, revision: record.revision, locked: record.locked });
  }
  for (const [player, subscribedNetId] of subscribers) {
    if (subscribedNetId !== netId) continue;
    try {
      const actor = actorFor(player, netId);
      const revisionKey = `${record.id}:${record.revision}:${actor.configureAce}:${actor.identifier}`;
      if (sentRevisions.get(player) !== revisionKey) {
        emitNet(EVENTS.changed, player, service.context(actor, record));
        sentRevisions.set(player, revisionKey);
      }
    } catch { subscribers.delete(player); sentRevisions.delete(player); }
  }
}
onNet(EVENTS.request, async (raw: unknown) => {
  const player = source; // capture before any await: the global changes between events
  if (!ready || !limiter.allow(player) || (pending.get(player) ?? 0) >= 2) {
    if (raw && typeof raw === 'object' && typeof (raw as { id?: unknown }).id === 'string') emitNet(EVENTS.response, player, { id: (raw as { id: string }).id.slice(0, 64), ok: false, error: ready ? 'Aguarde antes de enviar outra operação.' : 'O banco ECU ainda está iniciando.' });
    return;
  }
  let id = raw && typeof raw === 'object' && typeof (raw as { id?: unknown }).id === 'string' ? (raw as { id: string }).id.slice(0, 64) : '';
  let captured: Actor | undefined;
  try {
    const request = envelope(raw); id = request.id;
    const ids = seen.get(player) ?? new Map<string, number>();
    if (ids.has(id)) throw new Error('Esta requisição já foi processada.');
    if (ids.size >= 64) ids.delete(ids.keys().next().value!);
    ids.set(id, Date.now()); seen.set(player, ids);
    if (request.method === 'saveSession' && !limiter.allow(player, Date.now(), 7)) throw new Error('Aguarde para salvar outra sessão.');
    const netId = (request.payload as { netId: number }).netId;
    captured = actorFor(player, netId);
    pending.set(player, (pending.get(player) ?? 0) + 1);
    const response = await service.handle(request.method, request.payload, captured);
    await gameThread(() => {
      if (`${player}:${epochs.get(player) ?? 0}` !== captured!.token) return;
      subscribers.set(player, netId);
      const result = { id, ok: true, data: response } satisfies RpcResponse;
      if (request.method === 'getSession' || request.method === 'saveSession') TriggerLatentClientEvent(EVENTS.response, player, 256000, result);
      else emitNet(EVENTS.response, player, result);
      if (['saveCalibration', 'loadMap', 'setLock', 'grantAccess'].includes(request.method)) publish(netId);
    });
  } catch (error) {
    await gameThread(() => {
      if (captured && `${player}:${epochs.get(player) ?? 0}` !== captured.token) return;
      const message = error instanceof Error ? error.message : 'Não foi possível concluir a operação.';
      if (id) emitNet(EVENTS.response, player, { id, ok: false, error: message } satisfies RpcResponse);
    });
  } finally {
    const value = pending.get(player) ?? 0;
    if (captured && value && `${player}:${epochs.get(player) ?? 0}` === captured.token) pending.set(player, value - 1);
  }
});
on('playerDropped', () => {
  const player = source;
  epochs.set(player, (epochs.get(player) ?? 0) + 1);
  subscribers.delete(player); sentRevisions.delete(player); limiter.drop(player); seen.delete(player); pending.delete(player);
});
on('entityRemoved', (entity: number) => ownership.entityRemoved(entity));

async function registerVehicle(netId: number, persistentId: string, owner: string): Promise<boolean> {
  if (!ready) throw new Error('O banco ECU ainda está iniciando.');
  const snapshot = await gameThread(() => {
    integer(netId, 'Veículo', 1, 65535);
    const entity = NetworkGetEntityFromNetworkId(netId);
    if (!entity || !DoesEntityExist(entity) || GetEntityType(entity) !== 2 || GetVehicleType(entity) !== 'bike') throw new Error('Motocicleta inválida.');
    const modelHash = GetEntityModel(entity) >>> 0;
    return { netId, entity, modelHash, plate: GetVehicleNumberPlateText(entity).trim().toUpperCase() };
  });
  await ownership.register(snapshot, persistentId, identifier(owner), profileFor(snapshot.modelHash));
  await gameThread(() => {
    if (!DoesEntityExist(snapshot.entity) || NetworkGetEntityFromNetworkId(netId) !== snapshot.entity) { ownership.unbind(netId); return; }
    publish(netId);
  });
  return true;
}
// Local server exports only. Never exposed through RegisterNetEvent.
type ExportCallback = (ok: boolean, error?: string) => void;
function bridgeExport(name: string, fn: (...args: unknown[]) => Promise<unknown>): void {
  cfxExports(name, (...args: unknown[]) => {
    const callback = typeof args[args.length - 1] === 'function' ? args.pop() as ExportCallback : undefined;
    const result = fn(...args);
    if (!callback) return result;
    result.then(() => gameThread(() => callback(true))).catch(error => gameThread(() => callback(false, error instanceof Error ? error.message : 'Falha na integração ECU.')));
  });
}
bridgeExport('registerVehicle', (...args) => registerVehicle(args[0] as number, args[1] as string, args[2] as string));
cfxExports('unregisterVehicle', (netId: number) => ownership.unbind(netId));
bridgeExport('transferVehicle', (...args) => ownership.transfer(args[0] as string, args[1] as string));
bridgeExport('registerFrameworkVehicle', async (...args): Promise<boolean> => {
  const netId = args[0] as number;
  const ownerSource = args[1] as number;
  const snapshot = await gameThread(() => {
    const entity = NetworkGetEntityFromNetworkId(netId);
    if (!entity || !DoesEntityExist(entity)) throw new Error('Veículo inválido.');
    return { plate: GetVehicleNumberPlateText(entity).trim().toUpperCase(), owner: framework.playerIdentifier(ownerSource) };
  });
  const id = await framework.verifyOwnership(snapshot.plate, snapshot.owner);
  if (!id) throw new Error('Propriedade não confirmada pelo framework.');
  const persistentId = config.framework === 'esx' ? `esx:${Buffer.from(id).toString('base64url')}` : `${config.framework}:${id}`;
  return registerVehicle(netId, persistentId, snapshot.owner);
});
RegisterCommand('ecuregister', async (player: number, args: string[]) => {
  try {
    if (!ready) throw new Error('O banco ECU ainda está iniciando.');
    if (player !== 0 && !IsPlayerAceAllowed(String(player), config.adminAce)) throw new Error('Permissão athlon.admin necessária.');
    const persistentId = args[0];
    if (!persistentId) throw new Error('Uso: /ecuregister ID [jogadorProprietário]; console: ecuregister ID jogadorProprietário netId');
    const ownerSource = Number(args[1] ?? player);
    const netId = player === 0 ? Number(args[2]) : NetworkGetNetworkIdFromEntity(GetVehiclePedIsIn(GetPlayerPed(String(player)), false));
    const owner = framework.playerIdentifier(ownerSource);
    await registerVehicle(netId, persistentId, owner);
    await gameThread(() => {
      if (player) emitNet('chat:addMessage', player, { args: ['ECU', 'Motocicleta vinculada ao proprietário.'] });
      else console.log('[athlon_ecu] Motocicleta vinculada.');
    });
  } catch (error) {
    await gameThread(() => {
      if (player) emitNet('chat:addMessage', player, { args: ['ECU', (error as Error).message] });
      else console.error('[athlon_ecu]', (error as Error).message);
    });
  }
}, false);
const lockTimer = setInterval(() => {
  if (!ready) return;
  for (const [netId, binding] of ownership.getBindings()) {
    if (!DoesEntityExist(binding.entity) || NetworkGetEntityFromNetworkId(netId) !== binding.entity) ownership.unbind(netId);
    else publish(netId);
  }
}, 2000);
on('onResourceStop', (name: string) => { if (name === resource) clearInterval(lockTimer); });
database.init().then(() => gameThread(() => { ready = true; console.log(`[athlon_ecu] Banco ${config.persistence} pronto; aguardando vínculos de garagem.`); }))
  .catch(error => console.error('[athlon_ecu] Inicialização bloqueada:', (error as Error).message));
