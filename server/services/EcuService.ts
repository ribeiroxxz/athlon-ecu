import { randomUUID } from 'node:crypto';
import type { ApiMethod, Calibration, MapPreset, ResourceConfig, VehicleContext, VehicleProfile } from '../../shared/types';
import { validateCalibration, validateTelemetrySamples } from '../../shared/validation';
import { Database, type DatabaseState, type VehicleRecord } from '../repositories/Database';
import { canConfigure, requireConfigure, requireOwner, type Actor } from '../security/PermissionValidator';
import { boolean, identifier, integer, object, text } from '../security/InputValidator';
import { AntiTheftService } from './AntiTheftService';
import { VehicleOwnershipService } from './VehicleOwnershipService';

export class EcuService {
  private readonly antiTheft = new AntiTheftService();
  constructor(
    readonly database: Database,
    readonly ownership: VehicleOwnershipService,
    private readonly config: ResourceConfig,
    private readonly profileFor: (modelHash: number) => VehicleProfile,
    private readonly revalidate: (actor: Actor) => Promise<void>
  ) {}
  context(actor: Actor, vehicle: VehicleRecord): VehicleContext {
    return {
      vehicleId: vehicle.id, netId: actor.netId, profile: this.profileFor(actor.modelHash),
      calibration: vehicle.calibration, locked: vehicle.locked,
      canConfigure: canConfigure(actor, vehicle, this.config.requireAce), revision: vehicle.revision, activeMap: vehicle.activeMap
    };
  }
  private async mutate<T>(actor: Actor, fn: (state: DatabaseState, vehicle: VehicleRecord) => T, ownerOnly = false): Promise<T> {
    const bound = this.ownership.resolve(actor);
    return this.database.transaction(async state => {
      await this.revalidate(actor);
      // Bindings can change while the request is queued; an old request never edits a newly bound bike.
      const current = this.ownership.resolve(actor);
      if (current.id !== bound.id) throw new Error('O vínculo do veículo mudou. Reconecte a ECU.');
      const vehicle = state.vehicles[bound.id];
      if (ownerOnly) requireOwner(actor, vehicle);
      else requireConfigure(actor, vehicle, this.config.requireAce);
      return fn(state, vehicle);
    });
  }
  async handle(method: ApiMethod, payload: unknown, actor: Actor): Promise<unknown> {
    const data = object(payload);
    if (integer(data.netId, 'Veículo', 1, 65535) !== actor.netId) throw new Error('Veículo inválido.');
    const vehicle = this.ownership.resolve(actor);
    const profile = this.profileFor(actor.modelHash);
    if (method === 'connect') return this.context(actor, vehicle);
    requireConfigure(actor, vehicle, this.config.requireAce);
    switch (method) {
      case 'saveCalibration': {
        const calibration = validateCalibration(data.calibration, profile);
        const revision = integer(data.revision, 'Revisão');
        const record = await this.mutate(actor, (_state, current) => {
          if (current.revision !== revision) throw new Error('Calibração alterada em outra sessão. Reconecte antes de salvar.');
          current.calibration = calibration; current.revision++; current.activeMap = 'Personalizado';
          return current;
        });
        return this.context(actor, record);
      }
      case 'listMaps':
        return this.database.read(state => Object.values(state.maps).filter(map => map.model === profile.model && (map.creator === actor.identifier || map.shared)));
      case 'saveMap': {
        const calibration: Calibration = validateCalibration(data.calibration, profile);
        const name = text(data.name, 'Nome do mapa', 60);
        const description = text(data.description, 'Descrição', 300, 0);
        const shared = boolean(data.shared);
        const id = data.id === undefined ? randomUUID() : identifier(text(data.id, 'Mapa', 80));
        return this.mutate(actor, state => {
          const existing = state.maps[id];
          if (data.id !== undefined && !existing) throw new Error('Mapa não encontrado.');
          if (existing && existing.creator !== actor.identifier) throw new Error('Somente o criador pode editar o mapa. Duplique-o para criar sua versão.');
          if (!existing && Object.values(state.maps).filter(map => map.creator === actor.identifier).length >= this.config.maxMaps) throw new Error('Limite de mapas atingido.');
          const preset: MapPreset = { id, name, description, model: profile.model, calibration, shared, creator: actor.identifier, createdAt: existing?.createdAt ?? new Date().toISOString() };
          state.maps[id] = preset;
          return preset;
        });
      }
      case 'deleteMap': {
        const id = identifier(text(data.id, 'Mapa', 80));
        return this.mutate(actor, state => {
          const existing = state.maps[id];
          if (!existing || existing.creator !== actor.identifier) throw new Error('Mapa indisponível ou sem permissão.');
          delete state.maps[id];
          return null;
        });
      }
      case 'loadMap': {
        const id = identifier(text(data.id, 'Mapa', 80));
        const revision = integer(data.revision, 'Revisão');
        const record = await this.mutate(actor, (state, current) => {
          const map = state.maps[id];
          if (!map || map.model !== profile.model || map.creator !== actor.identifier && !map.shared) throw new Error('Mapa indisponível ou incompatível com a motocicleta.');
          if (current.revision !== revision) throw new Error('Calibração desatualizada. Reconecte a ECU.');
          current.calibration = validateCalibration(map.calibration, profile); current.activeMap = map.name; current.revision++;
          return current;
        });
        return this.context(actor, record);
      }
      case 'setLock': {
        const locked = boolean(data.locked);
        const record = await this.mutate(actor, (_state, current) => { this.antiTheft.setLock(actor, current, locked); return current; });
        return this.context(actor, record);
      }
      case 'grantAccess': {
        const id = identifier(data.identifier);
        return this.mutate(actor, (_state, current) => { this.antiTheft.grant(actor, current, id); return null; }, true);
      }
      case 'listSessions':
        return this.database.read(state => Object.values(state.sessions).filter(session => session.vehicleId === vehicle.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map(({ creator: _creator, ...session }) => ({ ...session, samples: [] })));
      case 'getSession': {
        const id = identifier(text(data.id, 'Sessão', 80));
        const metadata = this.database.read(state => state.sessions[id]);
        if (!metadata || metadata.vehicleId !== vehicle.id) throw new Error('Sessão não encontrada para este veículo.');
        const session = await this.database.session(id);
        await this.revalidate(actor);
        requireConfigure(actor, this.ownership.resolve(actor), this.config.requireAce);
        if (!session || session.vehicleId !== vehicle.id) throw new Error('Sessão não encontrada para este veículo.');
        const { creator: _creator, ...result } = session;
        return result;
      }
      case 'saveSession': {
        const name = text(data.name, 'Nome da sessão', 80);
        const samples = validateTelemetrySamples(data.samples, this.config.maxSamples);
        if (!samples.length) throw new Error('A sessão não possui amostras.');
        const id = randomUUID();
        return this.mutate(actor, (state, current) => {
          if (Object.values(state.sessions).filter(session => session.vehicleId === current.id).length >= this.config.maxSessions) throw new Error('Limite de sessões deste veículo atingido.');
          const session = { id, vehicleId: current.id, model: profile.model, name, createdAt: new Date().toISOString(), samples };
          state.sessions[id] = { ...session, creator: actor.identifier };
          return { ...session, samples: [] };
        });
      }
      default: throw new Error('Operação desconhecida.');
    }
  }
}
