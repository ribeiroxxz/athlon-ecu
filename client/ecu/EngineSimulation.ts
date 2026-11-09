import { approach, clamp, interpolateCurve, interpolateMap } from '../../shared/math';
import type { Calibration, EngineInput, EngineOutput, VehicleProfile } from '../../shared/types';
import { ClosedLoopController } from './ClosedLoopController';
import { FuelMapController } from './FuelMapController';
import { IdleController } from './IdleController';
import { IgnitionMapController } from './IgnitionMapController';
import { LaunchControl } from './LaunchControl';
import { PopsAndBangsController } from './PopsAndBangsController';
import { QuickshifterController } from './QuickshifterController';
import { cutFactor, RpmController } from './RpmController';
import { TwoStepController } from './TwoStepController';

/** Pure, bounded virtual engine. It does not claim to read real lambda, ignition or temperature sensors. */
export class EngineSimulation {
  private readonly fuel = new FuelMapController();
  private readonly ignition = new IgnitionMapController();
  private readonly limiter = new RpmController();
  private readonly twoStep = new TwoStepController();
  private readonly launch = new LaunchControl();
  private readonly quickshifter = new QuickshifterController();
  private readonly pops = new PopsAndBangsController();
  private readonly closedLoop = new ClosedLoopController();
  private readonly idle = new IdleController();
  private temperature = 25;
  private multiplier = 1;

  constructor(private readonly profile: VehicleProfile, private calibration: Calibration) {}

  updateCalibration(calibration: Calibration): void {
    this.calibration = calibration;
    this.resetControllers();
  }

  step(raw: EngineInput): EngineOutput {
    const input: EngineInput = {
      ...raw,
      dt: clamp(Number.isFinite(raw.dt) ? raw.dt : 0.02, 0.001, 0.1),
      rpm: clamp(Number.isFinite(raw.rpm) ? raw.rpm : 0, 0, this.profile.maxRpm * 1.2),
      tps: clamp(Number.isFinite(raw.tps) ? raw.tps : 0, 0, 100),
      speed: clamp(Number.isFinite(raw.speed) ? raw.speed : 0, 0, 500),
      engineHealth: clamp(Number.isFinite(raw.engineHealth) ? raw.engineHealth : 0, 0, 1000)
    };
    const calibration = this.calibration;
    const active = calibration.enabled && input.engineRunning && input.engineHealth > 0;
    const load = active ? clamp(input.tps / 100, 0, 1) : 0;
    const temperatureTarget = input.engineRunning ? 70 + load * 40 + input.rpm / this.profile.maxRpm * 10 - Math.min(input.speed, 120) * 0.08 : 25;
    this.temperature = approach(this.temperature, temperatureTarget, input.dt, input.engineRunning ? 45 : 180);
    const baseFuel = interpolateMap(calibration.fuel, input.rpm, input.tps);
    const correction = this.closedLoop.step(100 / baseFuel, input.dt, this.temperature, calibration.closedLoop, active && this.profile.features.closedLoop);
    const fuel = this.fuel.sample(calibration.fuel, input.rpm, input.tps, correction);
    const ignition = this.ignition.sample(calibration, input.rpm, input.tps, this.profile.maxRpm);
    const limiter = active && this.limiter.step(input.rpm, calibration.limiter);
    const controlInput = { ...input, engineRunning: active };
    const twoStep = this.twoStep.step(controlInput, calibration.twoStep, this.profile.features.twoStep);
    const launch = this.launch.step(controlInput, calibration.launch, twoStep.released, this.profile.features.launch, calibration.twoStep.rpm);
    const quickshifter = this.quickshifter.step(controlInput, calibration.quickshifter, this.profile.features.quickshifter);
    const pop = this.pops.step(controlInput, calibration.pops, this.profile.features.pops);
    const curve = clamp(interpolateCurve(this.profile.torqueCurve, input.rpm), 0, 1.2);
    const health = clamp(input.engineHealth / 850, 0.15, 1);
    const efficiency = clamp(fuel.efficiency * ignition.efficiency, 0.2, 1.12);
    let target = curve * efficiency * launch.factor * quickshifter.factor * health;
    if (limiter) target *= cutFactor(calibration.limiter.cut);
    if (twoStep.cut) target *= cutFactor(calibration.twoStep.cut);
    if (!active) target = input.engineRunning ? 1 : 0;
    // Cut attack must fit inside the minimum shift duration; restore torque more gently.
    const attackingCut = limiter || twoStep.cut || quickshifter.active;
    this.multiplier = clamp(approach(this.multiplier, target, input.dt, attackingCut ? 0.006 : 0.08), 0, 1.3);
    if (!calibration.enabled) this.multiplier = input.engineRunning ? 1 : 0;
    // GTA already multiplies physical drive torque by throttle. Do not square TPS in torqueMultiplier.
    const loadTorque = active ? Math.max(load, input.speed < 2 ? 0.025 : 0) : 0;
    let torque = this.profile.stockTorque * this.multiplier * loadTorque;
    const powerLimit = this.profile.stockPower * 0.73549875 * 1.3;
    const power = Math.min(torque * input.rpm / 9549.296586, powerLimit);
    if (input.rpm > 0) torque = power * 9549.296586 / input.rpm;
    let rpmTarget = active ? this.idle.step(input, this.temperature, calibration.idle) : undefined;
    if (twoStep.active) rpmTarget = Math.min(input.rpm, calibration.twoStep.rpm - (twoStep.cut ? 160 : 0));
    if (limiter) rpmTarget = Math.min(input.rpm, calibration.limiter.rpm - calibration.limiter.hysteresis - 10);
    return {
      torqueMultiplier: this.multiplier,
      rpmTarget,
      pop,
      cut: limiter || twoStep.cut || quickshifter.active,
      telemetry: {
        timestamp: input.timestamp, rpm: input.rpm, tps: input.tps, speed: input.speed, gear: input.gear,
        temperature: this.temperature, torque, power, fuel: fuel.fuel, advance: ignition.advance,
        lambda: fuel.lambda, correction, load, pressure: 101.325,
        limiter, twoStep: twoStep.active, quickshifter: quickshifter.active, launch: launch.active
      }
    };
  }

  private resetControllers(): void {
    this.limiter.reset(); this.twoStep.reset(); this.launch.reset(); this.quickshifter.reset();
    this.pops.reset(); this.closedLoop.reset();
  }

  reset(): void { this.resetControllers(); this.temperature = 25; this.multiplier = 1; }
}
