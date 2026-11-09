import type { Telemetry } from '../../shared/types';
export function analyzeSession(samples: Telemetry[]): { peakPower: number; peakTorque: number; topSpeed: number; zeroToHundred: number | null } {
  let start: number | undefined;
  let zeroToHundred: number | null = null;
  for (const sample of samples) {
    if (sample.speed < 3) start = sample.timestamp;
    if (start !== undefined && sample.speed >= 100) { zeroToHundred = (sample.timestamp - start) / 1000; break; }
  }
  return { peakPower: Math.max(0, ...samples.map(s => s.power)), peakTorque: Math.max(0, ...samples.map(s => s.torque)), topSpeed: Math.max(0, ...samples.map(s => s.speed)), zeroToHundred };
}
