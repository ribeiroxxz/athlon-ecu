import type { VehicleRecord } from '../repositories/Database';
import { requireOwner, type Actor } from '../security/PermissionValidator';
export class AntiTheftService {
  setLock(actor: Actor, vehicle: VehicleRecord, locked: boolean): void {
    if (locked || !vehicle.grants.includes(actor.identifier)) requireOwner(actor, vehicle);
    vehicle.locked = locked;
    vehicle.revision++;
  }
  grant(actor: Actor, vehicle: VehicleRecord, id: string): void {
    requireOwner(actor, vehicle);
    if (vehicle.grants.includes(id)) { vehicle.grants = vehicle.grants.filter(value => value !== id); }
    else {
      if (vehicle.grants.length >= 10) throw new Error('Limite de 10 autorizações atingido.');
      vehicle.grants.push(id);
    }
    vehicle.revision++;
  }
}
