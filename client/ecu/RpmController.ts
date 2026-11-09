import type { Calibration, CutType } from '../../shared/types';

export function cutFactor(type: CutType): number {
  return type === 'ignition' ? 0.08 : type === 'fuel' ? 0.025 : 0;
}

export class RpmController {
  private active = false;
  step(rpm: number, settings: Calibration['limiter']): boolean {
    if (this.active && rpm <= settings.rpm - settings.hysteresis) this.active = false;
    else if (!this.active && rpm >= settings.rpm) this.active = true;
    return this.active;
  }
  reset(): void { this.active = false; }
}
