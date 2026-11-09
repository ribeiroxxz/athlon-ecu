import { clamp } from '../../shared/math';
import type { Calibration, EngineInput } from '../../shared/types';

export class LaunchControl {
  private elapsedMs = Number.POSITIVE_INFINITY;
  private durationMs = 0;
  private startingTorque = 1;
  step(input: EngineInput, settings: Calibration['launch'], released: boolean, supported: boolean, launchRpm = 4500): { active: boolean; factor: number } {
    if (released) {
      this.elapsedMs = 0;
      const fullLaunch = supported && settings.enabled;
      this.durationMs = fullLaunch ? settings.rampMs : 200;
      this.startingTorque = fullLaunch ? settings.minTorque : 0.65;
    }
    if (!input.engineRunning || input.brake || input.tps < 5) this.elapsedMs = Number.POSITIVE_INFINITY;
    const active = this.elapsedMs < this.durationMs && input.speed < settings.endSpeed;
    if (!active) return { active: false, factor: 1 };
    // Speed and recovered RPM shape the ramp, which always reaches full torque without a final jump.
    const timeProgress = clamp(this.elapsedMs / Math.max(1, this.durationMs), 0, 1);
    const speedProgress = clamp(input.speed / settings.endSpeed, 0, 1);
    const rpmRecovery = clamp(input.rpm / Math.max(1, launchRpm), 0.3, 1);
    const smooth = timeProgress * timeProgress * (3 - 2 * timeProgress);
    const progress = smooth ** (1.4 - speedProgress * 0.4 - rpmRecovery * 0.3);
    this.elapsedMs += input.dt * 1000;
    return { active: true, factor: this.startingTorque + (1 - this.startingTorque) * progress };
  }
  reset(): void { this.elapsedMs = Number.POSITIVE_INFINITY; this.durationMs = 0; this.startingTorque = 1; }
}
