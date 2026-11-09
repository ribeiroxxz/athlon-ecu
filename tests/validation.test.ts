import { describe, expect, it } from 'vitest';
import { createDefaultCalibration, GENERIC_PROFILE, VEHICLE_PROFILES } from '../shared/defaults';
import { validateCalibration, validateTelemetrySamples } from '../shared/validation';
import { EngineSimulation } from '../client/ecu/EngineSimulation';

const profile = VEHICLE_PROFILES[0];
const sample = () => new EngineSimulation(profile, createDefaultCalibration(profile)).step({ timestamp: 1000, dt: 0.02, rpm: 5000, tps: 40, speed: 50, gear: 3, brake: false, engineRunning: true, manualShift: false, engineHealth: 1000 }).telemetry;

describe('validação de calibração não confiável', () => {
  it('aceita todos os padrões e reconstrói os objetos sem referências compartilhadas', () => {
    for (const p of [...VEHICLE_PROFILES, GENERIC_PROFILE]) {
      const original = createDefaultCalibration(p);
      const accepted = validateCalibration(original, p);
      expect(accepted).toEqual(original); expect(accepted.fuel.values).not.toBe(original.fuel.values);
    }
  });
  it('rejeita campos desconhecidos, potência arbitrária e formato incompleto', () => {
    expect(() => validateCalibration({ ...createDefaultCalibration(profile), power: 999 }, profile)).toThrow();
    expect(() => validateCalibration({}, profile)).toThrow();
    expect(() => validateCalibration(null, profile)).toThrow();
  });
  it('rejeita NaN, eixos repetidos, células sem limites e mapas de formatos distintos', () => {
    const nan = createDefaultCalibration(profile); nan.fuel.values[0][0] = Number.NaN;
    expect(() => validateCalibration(nan, profile)).toThrow();
    const axis = createDefaultCalibration(profile); axis.fuel.rpm[1] = axis.fuel.rpm[0];
    expect(() => validateCalibration(axis, profile)).toThrow();
    const oversized = createDefaultCalibration(profile); oversized.fuel.values[0][0] = 10000;
    expect(() => validateCalibration(oversized, profile)).toThrow();
    const dimensions = createDefaultCalibration(profile); dimensions.ignition.values.pop();
    expect(() => validateCalibration(dimensions, profile)).toThrow();
    const different = createDefaultCalibration(profile); different.ignition.rpm[1] += 100;
    expect(() => validateCalibration(different, profile)).toThrow();
  });
  it('rejeita limites incompatíveis com a motocicleta e módulos não suportados', () => {
    const calibration = createDefaultCalibration(profile); calibration.limiter.rpm = profile.maxRpm + 1;
    expect(() => validateCalibration(calibration, profile)).toThrow();
    const generic = createDefaultCalibration(GENERIC_PROFILE); generic.twoStep.enabled = true;
    expect(() => validateCalibration(generic, GENERIC_PROFILE)).toThrow();
    const badIdle = createDefaultCalibration(profile); badIdle.idle.minRpm = 2500;
    expect(() => validateCalibration(badIdle, profile)).toThrow();
  });
});

describe('validação de datalogger', () => {
  it('aceita sessão real gerada pelo modelo virtual', () => {
    const input = sample(); expect(validateTelemetrySamples([input], 10)).toEqual([input]);
  });
  it('limita quantidade, tipos e ordem temporal', () => {
    expect(() => validateTelemetrySamples([], 10)).toThrow();
    expect(() => validateTelemetrySamples([sample(), sample()], 1)).toThrow();
    expect(() => validateTelemetrySamples([{ ...sample(), tps: '100' }], 10)).toThrow();
    expect(() => validateTelemetrySamples([{ ...sample(), rpm: Number.POSITIVE_INFINITY }], 10)).toThrow();
    expect(() => validateTelemetrySamples([{ ...sample(), timestamp: 1001 }, sample()], 10)).toThrow();
    expect(() => validateTelemetrySamples([{ ...sample(), gear: 2.5 }], 10)).toThrow();
    expect(() => validateTelemetrySamples([{ ...sample(), owner: 'fraude' }], 10)).toThrow();
  });
});
