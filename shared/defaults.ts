import type { Calibration, ResourceConfig, VehicleProfile } from './types';
import profiles from '../config/vehicles.json';
import config from '../config/config.json';
import defaults from '../config/defaults.json';
export const DEFAULT_CONFIG = config as ResourceConfig;
export const VEHICLE_PROFILES = profiles as VehicleProfile[];
export const GENERIC_PROFILE: VehicleProfile = { ...VEHICLE_PROFILES[0], model: 'generic', name: 'Motocicleta genérica', maxRpm: 9500, stockLimiter: 9000, features: { twoStep: false, launch: false, quickshifter: false, pops: false, closedLoop: true } };
export function createDefaultCalibration(profile: VehicleProfile): Calibration {
  const rpm = defaults.rpmAxis.filter(v => v >= profile.minRpm && v <= profile.maxRpm);
  if (rpm[0] !== profile.minRpm) rpm.unshift(profile.minRpm);
  if (rpm[rpm.length - 1] !== profile.maxRpm) rpm.push(profile.maxRpm);
  const tps = [...defaults.tpsAxis];
  return {
    enabled: true,
    fuel: { rpm: [...rpm], tps: [...tps], values: tps.map(() => rpm.map(() => defaults.fuelPercent)) },
    ignition: { rpm: [...rpm], tps: [...tps], values: tps.map(t => rpm.map(r => +(defaults.ignitionDegrees - 8 + 16 * Math.min(r / 7500, 1) - t * 0.05).toFixed(1))) },
    limiter: { rpm: profile.stockLimiter, hysteresis: 220, cut: 'ignition' },
    twoStep: { enabled: false, rpm: Math.min(4500, profile.stockLimiter), minTps: 35, maxSpeed: 3, holdMs: 200, cut: 'ignition' },
    launch: { enabled: false, rampMs: 1500, endSpeed: 45, minTorque: 0.55 },
    quickshifter: { enabled: false, cutMs: 70, minRpm: Math.max(profile.idleRpm + 500, Math.min(4000, profile.stockLimiter)), minSpeed: 15, minTps: 35, torqueCut: 0.85, recoveryMs: 100, manual: false },
    pops: { enabled: false, intensity: 0.5, frequency: 3, minRpm: Math.max(profile.minRpm, Math.min(3500, profile.stockLimiter - 500)), maxRpm: profile.stockLimiter, sensitivity: 15, volume: 0.4, profile: profile.exhaust },
    closedLoop: { enabled: true, targetLambda: 1, gain: 0.6, maxCorrection: 0.15, responseMs: 1500 },
    idle: { rpm: profile.idleRpm, minRpm: profile.minRpm, automatic: true, stability: 0.8, temperatureCompensation: 200 },
    ignitionCorrection: { low: 0, high: 0 }
  };
}
