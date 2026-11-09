import { describe, expect, it } from 'vitest';
import { parseConfig, parseProfiles } from '../shared/config';
import { DEFAULT_CONFIG, VEHICLE_PROFILES, createDefaultCalibration } from '../shared/defaults';
import { validateCalibration } from '../shared/validation';
describe('cadastros e configuração', () => {
  it('aceita configurações e defaults independentes de todas as motos', () => {
    expect(parseConfig(DEFAULT_CONFIG)).toEqual(DEFAULT_CONFIG);
    for (const profile of parseProfiles(VEHICLE_PROFILES)) expect(validateCalibration(createDefaultCalibration(profile),profile)).toBeDefined();
  });
  it('rejeita loops excessivos, modelo duplicado e curvas sem ordenação', () => {
    expect(() => parseConfig({...DEFAULT_CONFIG,physicsMs:0})).toThrow();
    expect(() => parseProfiles([VEHICLE_PROFILES[0],VEHICLE_PROFILES[0]])).toThrow();
    expect(() => parseProfiles([{...VEHICLE_PROFILES[0],torqueCurve:[[2000,1],[1000,0.5]]}])).toThrow();
  });
});
