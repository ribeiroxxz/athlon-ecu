import { clamp, interpolateMap } from '../../shared/math';
import type { Calibration } from '../../shared/types';

export class IgnitionMapController {
  sample(calibration: Calibration, rpm: number, tps: number, maxRpm: number): { advance: number; efficiency: number } {
    const blend = clamp(rpm / maxRpm, 0, 1);
    const correction = calibration.ignitionCorrection.low * (1 - blend) + calibration.ignitionCorrection.high * blend;
    const advance = clamp(interpolateMap(calibration.ignition, rpm, tps) + correction, -20, 55);
    const optimum = 12 + 16 * Math.min(rpm / 7500, 1) - tps * 0.05;
    const efficiency = clamp(1.015 - 0.0018 * (advance - optimum) ** 2, 0.45, 1.015);
    return { advance, efficiency };
  }
}
