import { approach, clamp } from '../../shared/math';
import type { Calibration, EngineInput } from '../../shared/types';

export class IdleController {
  step(input: EngineInput, temperature: number, settings: Calibration['idle']): number | undefined {
    if (!settings.automatic || !input.engineRunning || input.tps > 3 || input.speed > 2) return undefined;
    const cold = clamp((75 - temperature) / 55, 0, 1);
    const target = Math.max(settings.minRpm, settings.rpm + settings.temperatureCompensation * cold);
    return approach(input.rpm, target, input.dt, 0.08 + (1 - settings.stability) * 0.6);
  }
}
