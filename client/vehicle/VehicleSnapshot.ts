import { exists, HANDLING_FIELDS, type HandlingField } from '../utils/NativeWrapper';

export class VehicleSnapshot {
  readonly model: number;
  readonly netId: number;
  readonly original: Record<HandlingField, number>;
  constructor(readonly vehicle: number) {
    this.model = GetEntityModel(vehicle);
    this.netId = NetworkGetNetworkIdFromEntity(vehicle);
    this.original = Object.fromEntries(HANDLING_FIELDS.map(field => [field, GetVehicleHandlingFloat(vehicle, 'CHandlingData', field)])) as Record<HandlingField, number>;
  }
  valid(): boolean { return exists(this.vehicle) && GetEntityModel(this.vehicle) === this.model && NetworkGetNetworkIdFromEntity(this.vehicle) === this.netId; }
  restore(): boolean {
    // Handling overrides are local; undo them even after network ownership migrates.
    if (!this.valid()) return false;
    for (const field of HANDLING_FIELDS) SetVehicleHandlingFloat(this.vehicle, 'CHandlingData', field, this.original[field]);
    SetVehicleCheatPowerIncrease(this.vehicle, 1);
    return true;
  }
}
