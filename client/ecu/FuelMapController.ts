import { clamp, interpolateMap } from '../../shared/math';
import type { GridMap } from '../../shared/types';

export class FuelMapController {
  sample(map: GridMap, rpm: number, tps: number, correction: number): { fuel: number; lambda: number; efficiency: number } {
    const fuel = interpolateMap(map, rpm, tps) * (1 + correction);
    const lambda = clamp(100 / Math.max(1, fuel), 0.4, 2.5);
    // A slight enrichment under load yields a small gain; excessive richness/leaning loses torque.
    const optimum = 1 - clamp(tps / 100, 0, 1) * 0.06;
    const efficiency = clamp(1.025 - 2.5 * (lambda - optimum) ** 2, 0.45, 1.025);
    return { fuel, lambda, efficiency };
  }
}
