import type { Calibration, EngineInput } from '../../shared/types';

export class PopsAndBangsController {
  private previousTps = 0;
  private overrunMs = 0;
  private untilPopMs = 0;
  step(input: EngineInput, settings: Calibration['pops'], supported: boolean): boolean {
    const closure = this.previousTps - input.tps;
    this.previousTps = input.tps;
    const eligible = supported && settings.enabled && settings.intensity > 0 && input.engineRunning && input.rpm >= settings.minRpm && input.rpm <= settings.maxRpm && input.speed > 2 && input.tps <= 15;
    if (!eligible) { this.overrunMs = 0; this.untilPopMs = 0; return false; }
    if (closure >= settings.sensitivity) {
      this.overrunMs = 300 + settings.intensity * 900;
      this.untilPopMs = 0;
    }
    this.overrunMs -= input.dt * 1000;
    this.untilPopMs -= input.dt * 1000;
    if (this.overrunMs > 0 && this.untilPopMs <= 0) {
      this.untilPopMs = 1000 / settings.frequency;
      return true;
    }
    return false;
  }
  reset(): void { this.previousTps = 0; this.overrunMs = 0; this.untilPopMs = 0; }
}
