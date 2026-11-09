import type { EngineOutput, VehicleProfile } from '../../shared/types';
import { controlling } from '../utils/NativeWrapper';
import { VehicleSnapshot } from './VehicleSnapshot';

export class VehiclePhysics {
  private snapshot?: VehicleSnapshot;
  private output?: EngineOutput;
  private profile?: VehicleProfile;
  private pending: VehicleSnapshot[] = [];
  attach(vehicle: number, profile: VehicleProfile): void {
    this.detach();
    this.snapshot = new VehicleSnapshot(vehicle);
    this.profile = profile;
    // Only validated, model-specific relative changes. Traction/clutch/top-speed stay captured for restoration.
    SetVehicleHandlingFloat(vehicle, 'CHandlingData', 'fInitialDriveForce', this.snapshot.original.fInitialDriveForce * Math.min(1.1, Math.max(0.9, profile.handling.driveForceScale)));
    SetVehicleHandlingFloat(vehicle, 'CHandlingData', 'fDriveInertia', this.snapshot.original.fDriveInertia * Math.min(1.1, Math.max(0.9, profile.handling.inertiaScale)));
  }
  update(output: EngineOutput): void { this.output = output; }
  frame(locked: boolean): void {
    const snapshot = this.snapshot;
    if (!snapshot?.valid() || !controlling(snapshot.vehicle)) return;
    const vehicle = snapshot.vehicle;
    if (locked) {
      SetVehicleCheatPowerIncrease(vehicle, 0);
      SetVehicleEngineOn(vehicle, false, true, true);
      return;
    }
    if (!this.output || !this.profile) return;
    SetVehicleCheatPowerIncrease(vehicle, Math.min(1.3, Math.max(0, this.output.torqueMultiplier)));
    if (this.output.rpmTarget !== undefined && GetIsVehicleEngineRunning(vehicle)) {
      SetVehicleCurrentRpm(vehicle, Math.min(1, Math.max(0, this.output.rpmTarget / this.profile.maxRpm)));
    }
  }
  detach(): void {
    if (this.snapshot && !this.snapshot.restore() && this.snapshot.valid()) this.pending.push(this.snapshot);
    this.snapshot = undefined; this.output = undefined; this.profile = undefined;
  }
  retryRestorations(): void {
    this.pending = this.pending.filter(s => s.valid() && !s.restore()).slice(-8);
  }
  stop(): void { this.detach(); this.retryRestorations(); }
}
