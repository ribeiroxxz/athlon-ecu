import { clamp } from '../../shared/math';
import type { Calibration, EngineInput } from '../../shared/types';

export class QuickshifterController {
  private gear: number | undefined;
  private previousManual = false;
  private elapsedMs = Number.POSITIVE_INFINITY;
  step(input: EngineInput, settings: Calibration['quickshifter'], supported: boolean): { active: boolean; factor: number } {
    const upshift = this.gear !== undefined && this.gear >= 1 && input.gear === this.gear + 1;
    const manual = input.manualShift && !this.previousManual;
    this.gear = input.gear;
    this.previousManual = input.manualShift;
    const eligible = supported && settings.enabled && input.engineRunning && input.rpm >= settings.minRpm && input.speed >= settings.minSpeed && input.tps >= settings.minTps;
    const duration = settings.cutMs + settings.recoveryMs;
    if (!eligible) { this.elapsedMs = Number.POSITIVE_INFINITY; return { active: false, factor: 1 }; }
    if ((settings.manual ? manual : upshift) && this.elapsedMs >= duration) this.elapsedMs = 0;
    const active = this.elapsedMs < duration;
    const recovery = clamp((this.elapsedMs - settings.cutMs) / settings.recoveryMs, 0, 1);
    const factor = active ? 1 - settings.torqueCut * (1 - recovery) : 1;
    this.elapsedMs += input.dt * 1000;
    return { active, factor };
  }
  reset(): void { this.gear = undefined; this.previousManual = false; this.elapsedMs = Number.POSITIVE_INFINITY; }
}
