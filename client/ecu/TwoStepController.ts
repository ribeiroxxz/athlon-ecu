import type { Calibration, EngineInput } from '../../shared/types';

export interface TwoStepState { active: boolean; cut: boolean; released: boolean }
export class TwoStepController {
  private heldMs = 0;
  private active = false;
  private cutting = false;
  step(input: EngineInput, settings: Calibration['twoStep'], supported: boolean): TwoStepState {
    const eligible = supported && settings.enabled && input.engineRunning && input.speed <= settings.maxSpeed && input.brake && input.tps >= settings.minTps;
    const released = this.active && !input.brake && input.tps >= settings.minTps && input.engineRunning;
    if (eligible) {
      this.heldMs += input.dt * 1000;
      this.active = this.heldMs >= settings.holdMs;
      if (this.active) {
        if (input.rpm >= settings.rpm) this.cutting = true;
        else if (input.rpm <= settings.rpm - 150) this.cutting = false;
      }
    } else {
      this.heldMs = 0;
      this.active = false;
      this.cutting = false;
    }
    return { active: this.active, cut: this.active && this.cutting, released };
  }
  reset(): void { this.heldMs = 0; this.active = false; this.cutting = false; }
}
