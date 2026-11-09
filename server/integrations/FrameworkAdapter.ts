import type { ResourceConfig } from '../../shared/types';
import type { SqlQuery } from '../repositories/OxmysqlStorage';

export interface FrameworkBridge {
  playerIdentifier(source: number): string;
  verifyOwnership(plate: string, identifier: string): Promise<string | null>;
}
export function createFrameworkBridge(
  framework: ResourceConfig['framework'],
  getExport: (resource: string) => Record<string, (...args: unknown[]) => unknown>,
  license: (source: number) => string,
  query: SqlQuery
): FrameworkBridge {
  const playerIdentifier = (source: number): string => {
    if (framework === 'qbcore') {
      const core = getExport('qb-core').GetCoreObject() as { Functions: { GetPlayer(id: number): { PlayerData: { citizenid: string } } | undefined } };
      const player = core.Functions.GetPlayer(source);
      if (!player?.PlayerData.citizenid) throw new Error('Personagem QBCore indisponível.');
      return player.PlayerData.citizenid;
    }
    if (framework === 'qbox') {
      const player = getExport('qbx_core').GetPlayer(source) as { PlayerData?: { citizenid: string } } | undefined;
      if (!player?.PlayerData?.citizenid) throw new Error('Personagem Qbox indisponível.');
      return player.PlayerData.citizenid;
    }
    if (framework === 'esx') {
      const esx = getExport('es_extended').getSharedObject() as { GetPlayerFromId(id: number): { getIdentifier(): string } | undefined };
      const player = esx.GetPlayerFromId(source);
      if (!player) throw new Error('Personagem ESX indisponível.');
      return player.getIdentifier();
    }
    return license(source);
  };
  return {
    playerIdentifier,
    async verifyOwnership(plate, owner) {
      if (framework === 'qbcore' || framework === 'qbox') {
        const rows = await query<{ id: number; citizenid: string }[]>('SELECT id, citizenid FROM player_vehicles WHERE plate = ? LIMIT 2', [plate]);
        return rows.length === 1 && rows[0].citizenid === owner ? String(rows[0].id) : null;
      }
      if (framework === 'esx') {
        const rows = await query<{ owner: string; plate: string }[]>('SELECT owner, plate FROM owned_vehicles WHERE plate = ? LIMIT 2', [plate]);
        return rows.length === 1 && rows[0].owner === owner ? rows[0].plate : null;
      }
      return null;
    }
  };
}
