import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { VehiclePhysics } from '../client/vehicle/VehiclePhysics';
import { VEHICLE_PROFILES } from '../shared/defaults';
import { HANDLING_FIELDS } from '../client/utils/NativeWrapper';

describe('handling por entidade e limpeza', () => {
  let live: Set<number>;
  let values: Map<string, number>;
  beforeEach(() => {
    live = new Set([10, 20]); values = new Map();
    for (const vehicle of live) for (const field of HANDLING_FIELDS) values.set(`${vehicle}:${field}`, vehicle / 100);
    vi.stubGlobal('DoesEntityExist', (v: number) => live.has(v));
    vi.stubGlobal('GetEntityModel', (v: number) => v + 100);
    vi.stubGlobal('NetworkGetNetworkIdFromEntity', (v: number) => v + 1000);
    vi.stubGlobal('NetworkHasControlOfEntity', () => true);
    vi.stubGlobal('GetVehicleHandlingFloat', (v: number, _: string, field: string) => values.get(`${v}:${field}`));
    vi.stubGlobal('SetVehicleHandlingFloat', vi.fn((v: number, _: string, field: string, value: number) => values.set(`${v}:${field}`, value)));
    vi.stubGlobal('SetVehicleCheatPowerIncrease', vi.fn());
  });
  afterEach(() => vi.unstubAllGlobals());
  it('restaura o snapshot ao trocar de moto sem acumular alterações', () => {
    const physics = new VehiclePhysics();
    const profile = { ...VEHICLE_PROFILES[0], handling: { driveForceScale: 1.1, inertiaScale: 1.05 } };
    physics.attach(10, profile); expect(values.get('10:fInitialDriveForce')).toBeCloseTo(0.11);
    physics.attach(20, profile); expect(values.get('10:fInitialDriveForce')).toBe(0.1);
    physics.attach(20, profile); expect(values.get('20:fInitialDriveForce')).toBeCloseTo(0.22);
    physics.stop(); expect(values.get('20:fInitialDriveForce')).toBe(0.2);
  });
  it('limpa overrides locais após migração de controle e ignora entidade destruída', () => {
    const physics = new VehiclePhysics();
    physics.attach(10, VEHICLE_PROFILES[1]);
    vi.stubGlobal('NetworkHasControlOfEntity', () => false);
    physics.detach(); expect(values.get('10:fDriveInertia')).toBe(0.1);
    vi.stubGlobal('NetworkHasControlOfEntity', () => true);
    physics.attach(20, VEHICLE_PROFILES[1]);
    live.delete(20); vi.mocked(SetVehicleHandlingFloat).mockClear();
    physics.stop(); expect(SetVehicleHandlingFloat).not.toHaveBeenCalled();
  });
});
