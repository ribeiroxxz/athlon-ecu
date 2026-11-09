import type { EngineInput, ResourceConfig, VehicleProfile } from '../../shared/types';
import { GENERIC_PROFILE } from '../../shared/defaults';
import { parseConfig, parseProfiles } from '../../shared/config';

export const HANDLING_FIELDS = ['fInitialDriveForce', 'fInitialDriveMaxFlatVel', 'fDriveInertia', 'fClutchChangeRateScaleUpShift', 'fClutchChangeRateScaleDownShift', 'fTractionCurveMax', 'fTractionCurveMin', 'fLowSpeedTractionLossMult'] as const;
export type HandlingField = typeof HANDLING_FIELDS[number];
export function exists(vehicle: number): boolean { return vehicle !== 0 && DoesEntityExist(vehicle); }
export function controlling(vehicle: number): boolean {
  return exists(vehicle) && GetPedInVehicleSeat(vehicle, -1) === PlayerPedId() && NetworkHasControlOfEntity(vehicle);
}
export function sendNui(message: unknown): void { SendNuiMessage(JSON.stringify(message)); }
export function notify(message: string): void {
  sendNui({ type: 'notice', message });
  BeginTextCommandThefeedPost('STRING');
  AddTextComponentSubstringPlayerName(message);
  EndTextCommandThefeedPostTicker(false, false);
}
export function loadClientConfig(): ResourceConfig {
  return parseConfig(readConfigFile('config/config.json'));
}
export function loadProfiles(): VehicleProfile[] {
  return parseProfiles(readConfigFile('config/vehicles.json'));
}
function readConfigFile(path: string): unknown {
  const text = LoadResourceFile(GetCurrentResourceName(), path);
  if (typeof text !== 'string' || !text.length) throw new Error(`ATHLON ECU: arquivo ausente ou vazio: ${path}`);
  try { return JSON.parse(text); }
  catch { throw new Error(`ATHLON ECU: JSON inválido em ${path}`); }
}
export function profileFor(vehicle: number, profiles: VehicleProfile[], allowGeneric: boolean): VehicleProfile | undefined {
  if (!exists(vehicle) || GetVehicleClass(vehicle) !== 8) return;
  const hash = GetEntityModel(vehicle) >>> 0;
  const profile = profiles.find(p => ((p.hash ?? GetHashKey(p.model)) >>> 0) === hash);
  return profile ?? (allowGeneric ? { ...GENERIC_PROFILE, hash } : undefined);
}
export function readEngineInput(vehicle: number, profile: VehicleProfile, dt: number, manualShift: boolean): EngineInput {
  // Throttle offset is drive demand, not a physical TPS sensor. Controls remain the fallback.
  const offset = typeof GetVehicleThrottleOffset === 'function' ? GetVehicleThrottleOffset(vehicle) : 0;
  const input = Math.max(GetControlNormal(0, 71), Math.max(0, offset));
  return {
    timestamp: GetGameTimer(), dt,
    rpm: Math.max(0, GetVehicleCurrentRpm(vehicle)) * profile.maxRpm,
    tps: Math.min(100, Math.max(0, input * 100)), speed: GetEntitySpeed(vehicle) * 3.6,
    gear: Math.max(0, Math.min(GetVehicleCurrentGear(vehicle), GetVehicleHighGear(vehicle))),
    brake: IsControlPressed(0, 72) || IsControlPressed(0, 76),
    engineRunning: GetIsVehicleEngineRunning(vehicle), manualShift,
    engineHealth: GetVehicleEngineHealth(vehicle)
  };
}
