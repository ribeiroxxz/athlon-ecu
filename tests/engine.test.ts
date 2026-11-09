import { describe, expect, it } from 'vitest';
import { createDefaultCalibration, VEHICLE_PROFILES } from '../shared/defaults';
import { interpolateMap } from '../shared/math';
import type { EngineInput } from '../shared/types';
import { ClosedLoopController } from '../client/ecu/ClosedLoopController';
import { EngineSimulation } from '../client/ecu/EngineSimulation';
import { IdleController } from '../client/ecu/IdleController';
import { LaunchControl } from '../client/ecu/LaunchControl';
import { PopsAndBangsController } from '../client/ecu/PopsAndBangsController';
import { QuickshifterController } from '../client/ecu/QuickshifterController';
import { cutFactor, RpmController } from '../client/ecu/RpmController';
import { TwoStepController } from '../client/ecu/TwoStepController';

const profile = VEHICLE_PROFILES[0];
const settings = () => createDefaultCalibration(profile);
const input = (changes: Partial<EngineInput> = {}): EngineInput => ({ timestamp: 1000, dt: 0.02, rpm: 6500, tps: 100, speed: 60, gear: 2, brake: false, engineRunning: true, manualShift: false, engineHealth: 1000, ...changes });
function settle(engine: EngineSimulation, next = input(), ticks = 200) {
  let result = engine.step(next);
  for (let i = 1; i < ticks; i++) result = engine.step({ ...next, timestamp: next.timestamp + i * next.dt * 1000 });
  return result;
}

describe('interpolação e motor virtual', () => {
  it('interpola bilinearmente os dois eixos e limita os extremos', () => {
    const map = { rpm: [1000, 3000], tps: [0, 100], values: [[0, 20], [40, 60]] };
    expect(interpolateMap(map, 2000, 50)).toBe(30);
    expect(interpolateMap(map, -200, -10)).toBe(0);
    expect(interpolateMap(map, 50000, 200)).toBe(60);
    expect(interpolateMap(map, 3000, 0)).toBe(20);
  });
  it('mapas realmente mudam torque e potência e preservam a relação física', () => {
    const baseline = settings(); baseline.closedLoop.enabled = false;
    const lean = structuredClone(baseline); lean.fuel.values = lean.fuel.values.map(row => row.map(() => 65));
    const retarded = structuredClone(baseline); retarded.ignition.values = retarded.ignition.values.map(row => row.map(() => 0));
    const standard = settle(new EngineSimulation(profile, baseline));
    const poorFuel = settle(new EngineSimulation(profile, lean));
    const poorIgnition = settle(new EngineSimulation(profile, retarded));
    expect(standard.telemetry.torque).toBeGreaterThan(poorFuel.telemetry.torque * 1.5);
    expect(standard.telemetry.torque).toBeGreaterThan(poorIgnition.telemetry.torque * 1.5);
    expect(standard.telemetry.power).toBeCloseTo(standard.telemetry.torque * 6500 / 9549.296586, 8);
    expect(standard.telemetry.torque).toBeLessThan(profile.stockTorque * 1.12);
  });
  it('curvas por modelo e carga interferem no torque sem aplicar TPS duas vezes à física', () => {
    const first = settle(new EngineSimulation(profile, settings()));
    const second = settle(new EngineSimulation(VEHICLE_PROFILES[2], createDefaultCalibration(VEHICLE_PROFILES[2])));
    const low = settle(new EngineSimulation(profile, settings()), input({ tps: 30 }));
    expect(second.telemetry.torque).toBeGreaterThan(first.telemetry.torque * 1.5);
    expect(low.telemetry.torque).toBeLessThan(first.telemetry.torque * 0.4);
    expect(low.torqueMultiplier).toBeGreaterThan(first.torqueMultiplier * 0.9);
  });
  it('desliga sem torque virtual e sem estouros quando motor parado', () => {
    const result = settle(new EngineSimulation(profile, settings()), input({ engineRunning: false }));
    expect(result.telemetry.torque).toBe(0); expect(result.telemetry.power).toBe(0);
    expect(result.pop).toBe(false); expect(result.telemetry.limiter).toBe(false);
  });
  it('ECU desabilitada retorna multiplicador original e não intervém em marcha lenta', () => {
    const calibration = settings(); calibration.enabled = false;
    const result = new EngineSimulation(profile, calibration).step(input({ rpm: 10000, speed: 0 }));
    expect(result.torqueMultiplier).toBe(1); expect(result.rpmTarget).toBeUndefined();
    expect(result.telemetry.limiter).toBe(false);
  });
  it('corta torque rapidamente, histerese persiste, restaurando progressivamente', () => {
    const engine = new EngineSimulation(profile, settings());
    settle(engine);
    const cut = engine.step(input({ rpm: 9600 }));
    expect(cut.telemetry.limiter).toBe(true); expect(cut.torqueMultiplier).toBeLessThan(0.15);
    expect(engine.step(input({ rpm: 9400 })).telemetry.limiter).toBe(true);
    const resumed = engine.step(input({ rpm: 9200 }));
    expect(resumed.telemetry.limiter).toBe(false);
    expect(resumed.torqueMultiplier).toBeLessThan(0.5);
    expect(settle(engine, input({ rpm: 9200 })).torqueMultiplier).toBeGreaterThan(resumed.torqueMultiplier);
  });
  it('limita entradas não finitas e restaura controladores ao mudar calibração', () => {
    const engine = new EngineSimulation(profile, settings());
    engine.step(input({ rpm: 10000 })); engine.updateCalibration(settings());
    const output = engine.step(input({ rpm: 6500, tps: Number.NaN, dt: Number.POSITIVE_INFINITY }));
    expect(output.telemetry.tps).toBe(0);
    expect(Number.isFinite(output.torqueMultiplier)).toBe(true);
    expect(output.telemetry.limiter).toBe(false);
  });
});

describe('limitador, Two Step e largada', () => {
  it('usa histerese e três cortes distintos', () => {
    const limiter = new RpmController(); const config = settings().limiter;
    expect(limiter.step(9400, config)).toBe(false);
    expect(limiter.step(9500, config)).toBe(true);
    expect(limiter.step(9350, config)).toBe(true);
    expect(limiter.step(9280, config)).toBe(false);
    expect(cutFactor('ignition')).toBeGreaterThan(cutFactor('fuel'));
    expect(cutFactor('fuel')).toBeGreaterThan(cutFactor('combined'));
  });
  it('arma somente parado, freando e acelerando durante permanência mínima', () => {
    const control = new TwoStepController(); const config = settings().twoStep; config.enabled = true;
    const launch = input({ speed: 0, brake: true, rpm: 4700, dt: 0.1 });
    expect(control.step(launch, config, true).active).toBe(false);
    expect(control.step(launch, config, true)).toEqual({ active: true, cut: true, released: false });
    expect(control.step({ ...launch, rpm: 4400 }, config, true).cut).toBe(true);
    expect(control.step({ ...launch, rpm: 4350 }, config, true).cut).toBe(false);
    expect(control.step({ ...launch, brake: false }, config, true).released).toBe(true);
    expect(control.step({ ...launch, speed: 20 }, config, true).active).toBe(false);
    expect(control.step(launch, config, false).active).toBe(false);
  });
  it('libera torque gradualmente após soltar freio e não dispara em condução normal', () => {
    const controller = new LaunchControl(); const config = settings().launch; config.enabled = true;
    const launch = input({ speed: 0, rpm: 4500, dt: 0.1 });
    expect(controller.step(launch, config, false, true).active).toBe(false);
    const first = controller.step(launch, config, true, true);
    expect(first.factor).toBe(config.minTorque);
    let previous = first.factor;
    for (let i = 0; i < 15; i++) {
      const next = controller.step({ ...launch, speed: i * 2 }, config, false, true);
      expect(next.factor).toBeGreaterThanOrEqual(previous); previous = next.factor;
    }
    expect(previous).toBe(1);
    expect(controller.step(launch, config, false, true).active).toBe(false);
  });
  it('integra Two Step e Launch Control sem manter o corte após soltar freio', () => {
    const calibration = settings(); calibration.twoStep.enabled = true; calibration.launch.enabled = true;
    const engine = new EngineSimulation(profile, calibration);
    const stopped = input({ speed: 0, brake: true, rpm: 4600 });
    const held = settle(engine, stopped, 20);
    expect(held.telemetry.twoStep).toBe(true); expect(held.cut).toBe(true);
    const released = engine.step({ ...stopped, brake: false });
    expect(released.telemetry.twoStep).toBe(false); expect(released.telemetry.launch).toBe(true);
    expect(released.cut).toBe(false);
    expect(settle(engine, input({ speed: 50, rpm: 6500 })).torqueMultiplier).toBeGreaterThan(released.torqueMultiplier);
  });
});

describe('Quickshifter e escapamento', () => {
  it('corta uma subida válida e retorna progressivamente', () => {
    const controller = new QuickshifterController(); const config = settings().quickshifter; config.enabled = true;
    expect(controller.step(input({ gear: 2 }), config, true).active).toBe(false);
    expect(controller.step(input({ gear: 3 }), config, true).factor).toBeCloseTo(0.15);
    const factors: number[] = [];
    for (let i = 0; i < 15; i++) factors.push(controller.step(input({ gear: 3 }), config, true).factor);
    expect(factors.some(value => value > 0.15 && value < 1)).toBe(true);
    expect(factors.at(-1)).toBe(1);
  });
  it('ignora redução, neutro, marcha inicial, baixa velocidade e fallback mantido', () => {
    const config = settings().quickshifter; config.enabled = true;
    const control = new QuickshifterController();
    control.step(input({ gear: 3 }), config, true);
    expect(control.step(input({ gear: 2 }), config, true).active).toBe(false);
    expect(control.step(input({ gear: 3, speed: 2 }), config, true).active).toBe(false);
    config.manual = true;
    expect(control.step(input({ manualShift: true }), config, true).active).toBe(true);
    for (let i = 0; i < 20; i++) control.step(input({ manualShift: true }), config, true);
    expect(control.step(input({ manualShift: true }), config, true).active).toBe(false);
  });
  it('estouros determinísticos exigem fechamento do acelerador e faixa de RPM', () => {
    const control = new PopsAndBangsController(); const config = settings().pops; config.enabled = true;
    for (let i = 0; i < 30; i++) expect(control.step(input({ tps: 0 }), config, true)).toBe(false);
    control.step(input({ tps: 70 }), config, true);
    expect(control.step(input({ tps: 0 }), config, true)).toBe(true);
    expect(control.step(input({ tps: 0 }), config, true)).toBe(false);
    control.step(input({ tps: 70 }), config, true);
    expect(control.step(input({ tps: 0, rpm: 1500 }), config, true)).toBe(false);
    control.step(input({ tps: 70 }), config, true);
    expect(control.step(input({ tps: 0, speed: 0 }), config, true)).toBe(false);
  });
});

describe('malha fechada e marcha lenta', () => {
  it('malha converge gradualmente e obedece limites sem oscilar', () => {
    const control = new ClosedLoopController(); const config = settings().closedLoop;
    const first = control.step(1.2, 0.02, 80, config, true);
    expect(first).toBeGreaterThan(0); expect(first).toBeLessThan(0.01);
    let correction = first;
    for (let i = 0; i < 2000; i++) {
      const next = control.step(1.2, 0.02, 80, config, true);
      expect(next).toBeGreaterThanOrEqual(correction); expect(next).toBeLessThanOrEqual(config.maxCorrection);
      correction = next;
    }
    expect(correction).toBeCloseTo(config.maxCorrection, 5);
    expect(control.step(1.2, 0.02, 20, config, true)).toBeLessThan(correction);
  });
  it('malha altera combustível e lambda após aquecimento virtual', () => {
    const calibration = settings(); calibration.fuel.values = calibration.fuel.values.map(row => row.map(() => 85));
    const open = structuredClone(calibration); open.closedLoop.enabled = false;
    const closedResult = settle(new EngineSimulation(profile, calibration), input({ dt: 0.1 }), 1000);
    const openResult = settle(new EngineSimulation(profile, open), input({ dt: 0.1 }), 1000);
    expect(closedResult.telemetry.correction).toBeGreaterThan(0.1);
    expect(closedResult.telemetry.lambda).toBeLessThan(openResult.telemetry.lambda);
    expect(closedResult.telemetry.torque).toBeGreaterThan(openResult.telemetry.torque);
  });
  it('marcha lenta compensa temperatura sem intervir durante condução', () => {
    const control = new IdleController(); const config = settings().idle;
    const cold = control.step(input({ rpm: 1100, tps: 0, speed: 0 }), 25, config);
    const warm = control.step(input({ rpm: 1100, tps: 0, speed: 0 }), 90, config);
    expect(cold).toBeGreaterThan(warm!);
    expect(control.step(input(), 25, config)).toBeUndefined();
  });
});
