import type { Actor } from '../security/PermissionValidator';
import type { Database, VehicleRecord } from '../repositories/Database';
import { createDefaultCalibration } from '../../shared/defaults';
import type { VehicleProfile } from '../../shared/types';
import { identifier, text } from '../security/InputValidator';
import { validateCalibration } from '../../shared/validation';

interface Binding { id: string; entity: number; modelHash: number; plate: string }
export class VehicleOwnershipService {
  private readonly bindings = new Map<number, Binding>();
  constructor(private readonly db: Database) {}
  resolve(actor: Actor): VehicleRecord {
    const binding = this.bindings.get(actor.netId);
    if (!binding || binding.entity !== actor.entity || binding.modelHash !== actor.modelHash || binding.plate !== actor.plate) throw new Error('Veículo não vinculado à garagem. Solicite o cadastro ao administrador.');
    const vehicle = this.db.read(state => state.vehicles[binding.id]);
    if (!vehicle) throw new Error('Cadastro do veículo indisponível.');
    return vehicle;
  }
  async register(actor: Pick<Actor, 'netId' | 'entity' | 'modelHash' | 'plate'>, id: string, owner: string, profile: VehicleProfile): Promise<VehicleRecord> {
    id = identifier(text(id, 'ID persistente', 80));
    owner = identifier(owner);
    const record = await this.db.transaction(state => {
      const existing = state.vehicles[id];
      if (existing && (existing.owner !== owner || existing.modelHash !== actor.modelHash)) throw new Error('Este ID já pertence a outro proprietário/modelo. Use transferVehicle para transferências.');
      if (existing) validateCalibration(existing.calibration, profile);
      const value: VehicleRecord = existing ? { ...existing, plate: actor.plate } : {
        id, owner, model: profile.model, modelHash: actor.modelHash, plate: actor.plate,
        calibration: createDefaultCalibration(profile), locked: false, grants: [], revision: 0, activeMap: 'Original'
      };
      state.vehicles[id] = value;
      return value;
    });
    this.bindings.set(actor.netId, { id, entity: actor.entity, modelHash: actor.modelHash, plate: actor.plate });
    return record;
  }
  unbind(netId: number): void { this.bindings.delete(netId); }
  entityRemoved(entity: number): void {
    for (const [netId, binding] of this.bindings) if (binding.entity === entity) this.bindings.delete(netId);
  }
  async transfer(id: string, owner: string): Promise<void> {
    id = identifier(text(id, 'ID persistente', 80));
    owner = identifier(owner);
    await this.db.transaction(state => {
      const vehicle = state.vehicles[id];
      if (!vehicle) throw new Error('Veículo não cadastrado.');
      vehicle.owner = owner; vehicle.grants = []; vehicle.revision++;
    });
    for (const [netId, binding] of this.bindings) if (binding.id === id) this.bindings.delete(netId);
  }
  getBindings(): [number, Binding][] { return [...this.bindings.entries()]; }
}
