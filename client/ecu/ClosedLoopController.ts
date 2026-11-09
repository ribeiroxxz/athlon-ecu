import { approach, clamp } from '../../shared/math';
import type { Calibration } from '../../shared/types';

export class ClosedLoopController {
  private correction = 0;
  step(baseLambda: number, dt: number, temperature: number, settings: Calibration['closedLoop'], supported: boolean): number {
    const enabled = supported && settings.enabled && temperature >= 40;
    const desired = enabled ? clamp(baseLambda / settings.targetLambda - 1, -settings.maxCorrection, settings.maxCorrection) : 0;
    const response = settings.responseMs / 1000 / settings.gain;
    this.correction = clamp(approach(this.correction, desired, dt, response), -settings.maxCorrection, settings.maxCorrection);
    return this.correction;
  }
  reset(): void { this.correction = 0; }
}
