import { afterEach, describe, expect, it } from 'vitest';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createDefaultCalibration, DEFAULT_CONFIG, VEHICLE_PROFILES } from '../shared/defaults';
import { Database, copy, emptyDatabase, type DatabaseState, type StorageAdapter } from '../server/repositories/Database';
import { JsonStorage } from '../server/repositories/JsonStorage';
import { OxmysqlStorage, type SqlQuery, type SqlStatement } from '../server/repositories/OxmysqlStorage';
import { EcuService } from '../server/services/EcuService';
import { VehicleOwnershipService } from '../server/services/VehicleOwnershipService';
import { canConfigure, type Actor } from '../server/security/PermissionValidator';
import { envelope } from '../server/security/InputValidator';
import { RateLimiter } from '../server/security/RateLimiter';
import type { Telemetry } from '../shared/types';
import { createFrameworkBridge } from '../server/integrations/FrameworkAdapter';

const profile = VEHICLE_PROFILES[0];
const calibration = () => createDefaultCalibration(profile);
const sample: Telemetry = { timestamp: 1000, rpm: 5000, tps: 50, speed: 40, gear: 2, temperature: 80, torque: 10, power: 5.2, fuel: 100, advance: 18, lambda: 1, correction: 0, load: 0.5, pressure: 101.3, limiter: false, twoStep: false, quickshifter: false, launch: false };
const actor: Actor = { source: 1, identifier: 'license:owner', netId: 10, entity: 100, modelHash: 123, plate: 'ECU01', token: '1:0', configureAce: true, admin: false };
class MemoryStorage implements StorageAdapter {
  state = emptyDatabase(); fail = false;
  async load(): Promise<DatabaseState> { return copy(this.state); }
  async save(state: DatabaseState): Promise<void> { if (this.fail) throw new Error('disk full'); this.state = copy(state); }
}
async function fixture(adapter: StorageAdapter = new MemoryStorage()) {
  const database = new Database(adapter); await database.init();
  const ownership = new VehicleOwnershipService(database);
  await ownership.register(actor, 'garage:1', actor.identifier, profile);
  const service = new EcuService(database, ownership, DEFAULT_CONFIG, () => profile, async () => undefined);
  return { database, ownership, service, adapter };
}
const directories: string[] = [];
afterEach(async () => { for (const directory of directories.splice(0)) await rm(directory, { recursive: true, force: true }); });

describe('propriedade e antifurto', () => {
  it('driver não proprietário recebe apenas contexto de execução e não pode calibrar', async () => {
    const { service } = await fixture();
    const stranger = { ...actor, source: 2, identifier: 'license:intruder' };
    const context = await service.handle('connect', { netId: 10 }, stranger) as { canConfigure: boolean };
    expect(context.canConfigure).toBe(false);
    await expect(service.handle('saveCalibration', { netId: 10, calibration: calibration(), revision: 0 }, stranger)).rejects.toThrow('autorização');
    await expect(service.handle('setLock', { netId: 10, locked: true }, stranger)).rejects.toThrow('autorização');
  });
  it('cadastro exige vínculo de entidade; placa copiada e netId reutilizado não autorizam', async () => {
    const { ownership } = await fixture();
    expect(() => ownership.resolve({ ...actor, netId: 11 })).toThrow('vinculado');
    expect(() => ownership.resolve({ ...actor, entity: 200 })).toThrow('vinculado');
    ownership.entityRemoved(100);
    expect(() => ownership.resolve(actor)).toThrow('vinculado');
  });
  it('proprietário autoriza desbloqueio e pode revogar sem permitir rearmar por terceiro', async () => {
    const { service, database } = await fixture();
    await service.handle('setLock', { netId: 10, locked: true }, actor);
    await service.handle('grantAccess', { netId: 10, identifier: 'license:friend' }, actor);
    const friend = { ...actor, source: 2, identifier: 'license:friend' };
    await service.handle('setLock', { netId: 10, locked: false }, friend);
    expect(database.read(s => s.vehicles['garage:1'].locked)).toBe(false);
    await expect(service.handle('setLock', { netId: 10, locked: true }, friend)).rejects.toThrow('proprietário');
    await expect(service.handle('grantAccess', { netId: 10, identifier: 'license:third' }, friend)).rejects.toThrow('proprietário');
    await service.handle('grantAccess', { netId: 10, identifier: 'license:friend' }, actor);
    expect(canConfigure(friend, database.read(s => s.vehicles['garage:1']), false)).toBe(false);
  });
  it('ACE adicional não substitui propriedade', async () => {
    const { database } = await fixture();
    const vehicle = database.read(s => s.vehicles['garage:1']);
    expect(canConfigure({ ...actor, configureAce: false }, vehicle, true)).toBe(false);
    expect(canConfigure({ ...actor, identifier: 'license:other', admin: true }, vehicle, false)).toBe(false);
  });
  it('não permite alterar proprietário pelo cadastro nem mantém grants após transferência', async () => {
    const { ownership, service, database } = await fixture();
    await expect(ownership.register(actor, 'garage:1', 'license:other', profile)).rejects.toThrow('outro');
    await service.handle('grantAccess', { netId: 10, identifier: 'license:friend' }, actor);
    await ownership.transfer('garage:1', 'license:new');
    expect(database.read(s => s.vehicles['garage:1'].grants)).toEqual([]);
    expect(() => ownership.resolve(actor)).toThrow('vinculado');
  });
});

describe('transações e persistência', () => {
  it('preserva mapa e bloqueio após reinicialização e re-vínculo confiável', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'athlon-ecu-')); directories.push(directory);
    const file = join(directory, 'ecu.json');
    const { service } = await fixture(new JsonStorage(file));
    const updated = calibration(); updated.fuel.values[0][0] = 108;
    await service.handle('saveCalibration', { netId: 10, calibration: updated, revision: 0 }, actor);
    await service.handle('setLock', { netId: 10, locked: true }, actor);
    const after = await fixture(new JsonStorage(file));
    expect(after.database.read(s => s.vehicles['garage:1'].locked)).toBe(true);
    expect(after.database.read(s => s.vehicles['garage:1'].calibration.fuel.values[0][0])).toBe(108);
    expect(JSON.parse(await readFile(file, 'utf8')).version).toBe(1);
  });
  it('serializa requisições concorrentes e recusa revisão antiga', async () => {
    const { service, database } = await fixture();
    const results = await Promise.allSettled([
      service.handle('saveCalibration', { netId: 10, calibration: calibration(), revision: 0 }, actor),
      service.handle('saveCalibration', { netId: 10, calibration: calibration(), revision: 0 }, actor)
    ]);
    expect(results.filter(result => result.status === 'fulfilled')).toHaveLength(1);
    expect(database.read(s => s.vehicles['garage:1'].revision)).toBe(1);
  });
  it('falha no disco não altera cache e fila continua utilizável', async () => {
    const adapter = new MemoryStorage(); const { service, database } = await fixture(adapter);
    adapter.fail = true;
    await expect(service.handle('setLock', { netId: 10, locked: true }, actor)).rejects.toThrow('disk full');
    expect(database.read(s => s.vehicles['garage:1'].locked)).toBe(false);
    adapter.fail = false;
    await service.handle('setLock', { netId: 10, locked: true }, actor);
    expect(database.read(s => s.vehicles['garage:1'].locked)).toBe(true);
  });
  it('recusa banco inválido em vez de substituir dados existentes', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'athlon-ecu-')); directories.push(directory);
    const file = join(directory, 'ecu.json'); await writeFile(file, '{broken');
    await expect(new Database(new JsonStorage(file)).init()).rejects.toThrow();
    expect(await readFile(file, 'utf8')).toBe('{broken');
  });
  it('valida sessão de piloto novamente antes do commit', async () => {
    const { database, ownership } = await fixture();
    const service = new EcuService(database, ownership, DEFAULT_CONFIG, () => profile, async () => { throw new Error('piloto mudou'); });
    await expect(service.handle('setLock', { netId: 10, locked: true }, actor)).rejects.toThrow('piloto mudou');
    expect(database.read(s => s.vehicles['garage:1'].locked)).toBe(false);
  });
  it('oxmysql grava somente documentos alterados em transação e propaga rollback', async () => {
    const batches: SqlStatement[][] = [];
    const query: SqlQuery = async <T>() => [] as T;
    let commit = true;
    const adapter = new OxmysqlStorage(query, async statements => { batches.push(statements); return commit; });
    const { service } = await fixture(adapter);
    expect(batches[0]).toHaveLength(1);
    expect(batches[0][0].query).toContain('athlon_ecu_vehicles');
    commit = false;
    await expect(service.handle('setLock', { netId: 10, locked: true }, actor)).rejects.toThrow('transação');
    commit = true;
    await service.handle('setLock', { netId: 10, locked: true }, actor);
    expect(batches.at(-1)).toHaveLength(1);
  });
  it('oxmysql mantém amostras fora do cache e carrega uma sessão sob demanda após reinício', async () => {
    const tables: Record<string, Record<string, string>> = { athlon_ecu_vehicles: {}, athlon_ecu_maps: {}, athlon_ecu_sessions: {} };
    const queries: string[] = [];
    const query: SqlQuery = async <T>(sql: string, params: unknown[]) => {
      queries.push(sql);
      const table = /FROM (athlon_ecu_\w+)/.exec(sql)![1];
      const rows = Object.entries(tables[table]).filter(([id]) => !sql.includes('WHERE id') || id === params[0]).map(([id, payload]) => {
        const document = JSON.parse(payload);
        if (sql.includes('JSON_REMOVE')) delete document.samples;
        return { id, payload: JSON.stringify(document) };
      });
      return rows as T;
    };
    const transaction = async (statements: SqlStatement[]) => {
      for (const statement of statements) {
        const table = /INTO (athlon_ecu_\w+)/.exec(statement.query)![1];
        tables[table][String(statement.values[0])] = String(statement.values[1]);
      }
      return true;
    };
    const { database, service } = await fixture(new OxmysqlStorage(query, transaction));
    const session = await service.handle('saveSession', { netId: 10, name: 'Volta', samples: [sample, { ...sample, timestamp: 1100 }] }, actor) as { id: string; samples: Telemetry[] };
    expect(session.samples).toEqual([]);
    expect(database.read(state => state.sessions[session.id].samples)).toEqual([]);
    await service.handle('saveCalibration', { netId: 10, calibration: calibration(), revision: 0 }, actor);
    expect(JSON.parse(tables.athlon_ecu_sessions[session.id]).samples).toHaveLength(2);
    const restarted = await fixture(new OxmysqlStorage(query, transaction));
    expect(restarted.database.read(state => state.sessions[session.id].samples)).toEqual([]);
    const full = await restarted.service.handle('getSession', { netId: 10, id: session.id }, actor) as { samples: Telemetry[] };
    expect(full.samples).toHaveLength(2);
    expect(queries.some(sql => sql.includes('JSON_REMOVE'))).toBe(true);
    expect(queries.at(-1)).toContain('WHERE id = ?');
  });
});

describe('mapas e limites de rede', () => {
  it('compartilha mapa compatível e impede edição do mapa de outro criador', async () => {
    const { service, database } = await fixture();
    const map = await service.handle('saveMap', { netId: 10, name: 'Rua', description: '', calibration: calibration(), shared: true }, actor) as { id: string };
    await service.handle('grantAccess', { netId: 10, identifier: 'license:friend' }, actor);
    const friend = { ...actor, identifier: 'license:friend' };
    expect(await service.handle('listMaps', { netId: 10 }, friend)).toHaveLength(1);
    await expect(service.handle('saveMap', { netId: 10, id: map.id, name: 'Cópia', description: '', calibration: calibration(), shared: true }, friend)).rejects.toThrow('criador');
    await service.handle('loadMap', { netId: 10, id: map.id, revision: 1 }, friend);
    expect(database.read(s => s.vehicles['garage:1'].activeMap)).toBe('Rua');
  });
  it('rejeita mapa incompatível mesmo se seu ID for conhecido', async () => {
    const { service, database } = await fixture();
    await database.transaction(state => { state.maps.other = { id: 'other', name: 'Outra moto', description: '', model: 'xre300', calibration: calibration(), shared: true, creator: actor.identifier, createdAt: new Date().toISOString() }; });
    await expect(service.handle('loadMap', { netId: 10, id: 'other', revision: 0 }, actor)).rejects.toThrow('incompatível');
  });
  it('limita eventos e remove bucket ao desconectar', () => {
    const limiter = new RateLimiter();
    for (let i = 0; i < 16; i++) expect(limiter.allow(1, 1000)).toBe(true);
    expect(limiter.allow(1, 1000)).toBe(false);
    expect(limiter.allow(1, 1500)).toBe(true);
    limiter.drop(1); expect(limiter.allow(1, 1500)).toBe(true);
  });
  it('recusa métodos arbitrários, netId falso e payload excessivamente profundo', () => {
    expect(() => envelope({ id: '1', method: 'setPower', payload: { netId: 10 } })).toThrow('desconhecida');
    expect(() => envelope({ id: '1', method: 'connect', payload: { netId: -1 } })).toThrow('Veículo');
    let value: unknown = 1; for (let i = 0; i < 12; i++) value = { child: value };
    expect(() => envelope({ id: '1', method: 'connect', payload: { netId: 10, value } })).toThrow('excessiva');
  });
  it('impede ler sessão de outro veículo e respeita limite de sessões', async () => {
    const { database, ownership } = await fixture();
    const service = new EcuService(database, ownership, { ...DEFAULT_CONFIG, maxSessions: 1 }, () => profile, async () => undefined);
    await service.handle('saveSession', { netId: 10, name: 'Volta 1', samples: [sample] }, actor);
    await expect(service.handle('saveSession', { netId: 10, name: 'Volta 2', samples: [sample] }, actor)).rejects.toThrow('Limite');
    await database.transaction(state => { state.sessions.other = { id: 'other', vehicleId: 'garage:other', model: profile.model, name: 'Privada', creator: 'license:other', createdAt: new Date().toISOString(), samples: [sample] }; });
    await expect(service.handle('getSession', { netId: 10, id: 'other' }, actor)).rejects.toThrow('este veículo');
  });
});

describe('adaptadores opcionais', () => {
  it('obtém personagem pelas APIs do framework e confirma propriedade sem usar dado do cliente', async () => {
    const resources: Record<string, Record<string, (...args: unknown[]) => unknown>> = {
      'qb-core': { GetCoreObject: () => ({ Functions: { GetPlayer: () => ({ PlayerData: { citizenid: 'CHAR123' } }) } }) },
      qbx_core: { GetPlayer: () => ({ PlayerData: { citizenid: 'CHAR123' } }) },
      es_extended: { getSharedObject: () => ({ GetPlayerFromId: () => ({ getIdentifier: () => 'char1:license123' }) }) }
    };
    const query: SqlQuery = async <T>(sql: string, params: unknown[]) => {
      expect(params).toEqual(['AB 123CD']);
      return (sql.includes('player_vehicles') ? [{ id: 55, citizenid: 'CHAR123' }] : [{ owner: 'char1:license123', plate: 'AB 123CD' }]) as T;
    };
    for (const name of ['qbcore', 'qbox', 'esx'] as const) {
      const bridge = createFrameworkBridge(name, resource => resources[resource], () => 'license:standalone', query);
      const owner = bridge.playerIdentifier(1);
      expect(await bridge.verifyOwnership('AB 123CD', owner)).toBe(name === 'esx' ? 'AB 123CD' : '55');
      expect(await bridge.verifyOwnership('AB 123CD', 'wrongOwner')).toBeNull();
    }
  });
  it('recusa placa duplicada em tabelas de propriedade', async () => {
    const query: SqlQuery = async <T>() => [{ id: 1, citizenid: 'CHAR123' }, { id: 2, citizenid: 'CHAR123' }] as T;
    const bridge = createFrameworkBridge('qbcore', () => ({}), () => 'license:standalone', query);
    expect(await bridge.verifyOwnership('ABC', 'CHAR123')).toBeNull();
  });
});
