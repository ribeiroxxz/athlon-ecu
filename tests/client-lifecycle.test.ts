import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDefaultCalibration, DEFAULT_CONFIG, VEHICLE_PROFILES } from '../shared/defaults';
import type { ApiMethod, VehicleContext, VehicleProfile } from '../shared/types';
import { NuiController } from '../client/nui/NuiController';
import type { RpcClient } from '../client/nui/RpcClient';
import { VehicleController } from '../client/vehicle/VehicleController';
import type { VehicleDetector } from '../client/vehicle/VehicleDetector';
import { loadClientConfig, loadProfiles } from '../client/utils/NativeWrapper';

const { physics } = vi.hoisted(() => ({ physics: [] as { attach: ReturnType<typeof vi.fn>; detach: ReturnType<typeof vi.fn>; update: ReturnType<typeof vi.fn>; frame: ReturnType<typeof vi.fn>; retryRestorations: ReturnType<typeof vi.fn>; stop: ReturnType<typeof vi.fn> }[] }));
vi.mock('../client/vehicle/VehiclePhysics', () => ({
  VehiclePhysics: class {
    attach = vi.fn(); detach = vi.fn(); update = vi.fn(); frame = vi.fn(); retryRestorations = vi.fn(); stop = vi.fn();
    constructor() { physics.push(this); }
  }
}));

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

const models = new Map([[10, 110], [20, 120]]);
const hashes = new Map([['cg160', 110], ['xre300', 120]]);
const netId = (vehicle: number) => vehicle + 1000;
const profileFor = (vehicle: number) => vehicle === 10 ? VEHICLE_PROFILES[0] : VEHICLE_PROFILES[2];
function contextFor(vehicle: number, extra: Partial<VehicleContext> = {}): VehicleContext {
  const profile = profileFor(vehicle);
  return { vehicleId: `garage:${vehicle}`, netId: netId(vehicle), profile, calibration: createDefaultCalibration(profile), locked: false, canConfigure: true, revision: 1, activeMap: 'Original', ...extra };
}

describe('ciclo de vida client/NUI', () => {
  let current: { vehicle: number; netId: number; profile: VehicleProfile } | undefined;
  let controlled: boolean;
  let timer: number;
  let nui: NuiController;
  let controller: VehicleController;
  let request: ReturnType<typeof vi.fn>;
  let handlers: Map<string, (data: unknown, cb: ReturnType<typeof vi.fn>) => void>;
  const setVehicle = (vehicle?: number) => { current = vehicle ? { vehicle, netId: netId(vehicle), profile: profileFor(vehicle) } : undefined; };
  const messages = () => vi.mocked(SendNuiMessage).mock.calls.map(([message]) => JSON.parse(message));

  beforeEach(() => {
    physics.length = 0; controlled = true; timer = 1000; handlers = new Map(); setVehicle(10);
    vi.stubGlobal('PlayerPedId', () => 1);
    vi.stubGlobal('DoesEntityExist', (vehicle: number) => models.has(vehicle));
    vi.stubGlobal('GetEntityModel', (vehicle: number) => models.get(vehicle) ?? 0);
    vi.stubGlobal('NetworkGetNetworkIdFromEntity', netId);
    vi.stubGlobal('NetworkHasControlOfEntity', () => controlled);
    vi.stubGlobal('GetPedInVehicleSeat', (vehicle: number) => current?.vehicle === vehicle ? 1 : 2);
    vi.stubGlobal('GetHashKey', (model: string) => hashes.get(model) ?? 0);
    vi.stubGlobal('GetGameTimer', () => timer);
    vi.stubGlobal('SendNuiMessage', vi.fn());
    vi.stubGlobal('SetNuiFocus', vi.fn()); vi.stubGlobal('SetNuiFocusKeepInput', vi.fn());
    vi.stubGlobal('SetVehicleEngineOn', vi.fn());
    vi.stubGlobal('GetVehicleCurrentRpm', () => 0.6);
    vi.stubGlobal('GetVehicleThrottleOffset', () => 1);
    vi.stubGlobal('GetControlNormal', () => 1);
    vi.stubGlobal('GetEntitySpeed', () => 20);
    vi.stubGlobal('GetVehicleCurrentGear', () => 2); vi.stubGlobal('GetVehicleHighGear', () => 5);
    vi.stubGlobal('IsControlPressed', () => false); vi.stubGlobal('GetIsVehicleEngineRunning', () => true);
    vi.stubGlobal('GetVehicleEngineHealth', () => 1000);
    vi.stubGlobal('RegisterNuiCallbackType', vi.fn());
    vi.stubGlobal('on', (name: string, handler: (data: unknown, cb: ReturnType<typeof vi.fn>) => void) => handlers.set(name, handler));
    vi.stubGlobal('removeEventListener', vi.fn((name: string) => handlers.delete(name)));
    request = vi.fn(async (method: ApiMethod, payload: { netId: number }) => {
      if (method !== 'connect') throw new Error('Resposta não configurada no teste');
      return contextFor(payload.netId - 1000);
    });
    nui = new NuiController();
    controller = new VehicleController({ ...DEFAULT_CONFIG }, { current: () => current } as VehicleDetector, { request } as unknown as RpcClient, nui);
  });
  afterEach(() => { controller.stop(); nui.stop(); vi.unstubAllGlobals(); });

  it('descarta conexão antiga após troca de moto, sem bloquear a conexão nova', async () => {
    const first = deferred<VehicleContext>(); const second = deferred<VehicleContext>();
    request.mockImplementationOnce(() => first.promise).mockImplementationOnce(() => second.promise);
    const connectingA = controller.detect(); await Promise.resolve();
    setVehicle(20); const connectingB = controller.detect(); await Promise.resolve();
    second.resolve(contextFor(20)); await connectingB;
    first.resolve(contextFor(10)); await connectingA;
    expect(physics[0].attach.mock.calls.map(([vehicle]) => vehicle)).toEqual([20]);
    expect(messages().filter(message => message.type === 'context').map(message => message.context.vehicleId)).toEqual(['garage:20']);
  });

  it('sair da moto cancela uma abertura pendente e impede foco tardio', async () => {
    const pending = deferred<VehicleContext>(); request.mockImplementationOnce(() => pending.promise);
    const opening = controller.open(); await Promise.resolve();
    setVehicle(); await controller.detect();
    pending.resolve(contextFor(10)); await opening;
    expect(nui.visible).toBe(false);
    expect(SetNuiFocus).not.toHaveBeenCalledWith(true, true);
    expect(physics[0].attach).not.toHaveBeenCalled();
  });

  it('pressionar o comando novamente cancela a abertura ainda em andamento', async () => {
    const pending = deferred<VehicleContext>(); request.mockImplementationOnce(() => pending.promise);
    const opening = controller.open(); await Promise.resolve(); await controller.open();
    pending.resolve(contextFor(10)); await opening;
    expect(nui.visible).toBe(false); expect(SetNuiFocus).not.toHaveBeenCalledWith(true, true);
  });

  it('rejeita resposta NUI da moto anterior em vez de confirmá-la na tela atual', async () => {
    await controller.open();
    const pending = deferred<VehicleContext>(); request.mockImplementationOnce(() => pending.promise);
    const saving = controller.nuiRpc({ method: 'saveCalibration', payload: { calibration: createDefaultCalibration(VEHICLE_PROFILES[0]), revision: 1 } });
    setVehicle(20); await controller.detect();
    pending.resolve(contextFor(10, { revision: 2 }));
    await expect(saving).rejects.toThrow('veículo mudou');
    expect(messages().filter(message => message.type === 'context').at(-1)?.context.vehicleId).toBe('garage:20');
  });

  it('restaura handling quando perde controle e readquire apenas para a mesma entidade', async () => {
    await controller.detect(); expect(physics[0].attach).toHaveBeenCalledTimes(1);
    controlled = false; controller.frame();
    expect(physics[0].detach).toHaveBeenCalledTimes(1);
    expect(physics[0].frame).not.toHaveBeenCalled();
    controlled = true; controller.frame();
    expect(physics[0].attach).toHaveBeenCalledTimes(2);
    setVehicle(); controller.frame();
    expect(physics[0].detach).toHaveBeenCalledTimes(2);
  });

  it('mantém antifurto ativo mesmo com a simulação da ECU desabilitada', async () => {
    const disabled = contextFor(10, { locked: true }); disabled.calibration.enabled = false;
    request.mockResolvedValueOnce(disabled);
    await controller.detect(); controller.physicsTick(); controller.frame();
    expect(physics[0].attach).not.toHaveBeenCalled(); expect(physics[0].update).not.toHaveBeenCalled();
    expect(SetVehicleEngineOn).toHaveBeenCalledWith(10, false, true, true);
  });

  it('recusa lock antigo ou de outro veículo e aplica contexto completo após lock parcial', async () => {
    await controller.detect();
    controller.updateLock(netId(10), 'garage:other', 50, true);
    controller.updateLock(netId(10), 'garage:10', 0, true);
    expect(messages().filter(message => message.type === 'context').at(-1)?.context.locked).toBe(false);
    controller.updateLock(netId(10), 'garage:10', 3, true);
    controller.acceptContext(contextFor(10, { revision: 2, locked: false }));
    expect(messages().filter(message => message.type === 'context').at(-1)?.context.locked).toBe(true);
    const updated = contextFor(10, { revision: 3, locked: true }); updated.calibration.enabled = false;
    controller.acceptContext(updated); controller.physicsTick();
    expect(messages().filter(message => message.type === 'context').at(-1)?.context.calibration.enabled).toBe(false);
    expect(physics[0].detach).toHaveBeenCalled();
    expect(physics[0].update).not.toHaveBeenCalled();
  });

  it('rejeita perfil de outro modelo e atualiza corretamente reativação da ECU', async () => {
    const disabled = contextFor(10); disabled.calibration.enabled = false;
    request.mockResolvedValueOnce(disabled); await controller.detect();
    controller.acceptContext(contextFor(10, { profile: VEHICLE_PROFILES[2], revision: 100 }));
    expect(messages().filter(message => message.type === 'context')).toHaveLength(1);
    controller.acceptContext(contextFor(10, { revision: 2 })); timer += 20; controller.physicsTick();
    expect(physics[0].attach).toHaveBeenCalledWith(10, VEHICLE_PROFILES[0]);
    expect(physics[0].update).toHaveBeenCalledTimes(1);
    expect(physics[0].update.mock.calls[0][0].torqueMultiplier).toBeGreaterThan(0);
  });

  it('mudança de identidade persistente fecha a tela e invalida operações pendentes', async () => {
    await controller.open();
    const pending = deferred<VehicleContext>(); request.mockImplementationOnce(() => pending.promise);
    const saving = controller.nuiRpc({ method: 'saveCalibration', payload: {} });
    controller.acceptContext(contextFor(10, { vehicleId: 'garage:new-binding', revision: 1 }));
    pending.resolve(contextFor(10, { revision: 2 }));
    await expect(saving).rejects.toThrow('veículo mudou');
    expect(nui.visible).toBe(false);
    expect(messages().filter(message => message.type === 'context').at(-1)?.context.vehicleId).toBe('garage:new-binding');
  });

  it('parar o resource impede resposta tardia de alterar handling ou recuperar foco', async () => {
    const pending = deferred<VehicleContext>(); request.mockImplementationOnce(() => pending.promise);
    const opening = controller.open(); await Promise.resolve(); controller.stop();
    pending.resolve(contextFor(10)); await opening;
    expect(physics[0].attach).not.toHaveBeenCalled();
    expect(SetNuiFocus).not.toHaveBeenCalledWith(true, true);
    expect(SetNuiFocus).toHaveBeenLastCalledWith(false, false);
  });

  it('NUI responde erro a callback pendente após stop e remove listeners', async () => {
    const pending = deferred<unknown>(); nui.register('test', () => pending.promise);
    const callback = vi.fn(); handlers.get('__cfx_nui:test')!({}, callback); await Promise.resolve();
    nui.stop(); pending.resolve('resultado antigo');
    await vi.waitFor(() => expect(callback).toHaveBeenCalledWith({ ok: false, error: 'Resource encerrado.' }));
    expect(handlers.size).toBe(0); expect(nui.visible).toBe(false);
  });

  it('falha claramente se configuração distribuída estiver ausente ou inválida', () => {
    vi.stubGlobal('GetCurrentResourceName', () => 'athlon_ecu');
    vi.stubGlobal('LoadResourceFile', () => null);
    expect(() => loadClientConfig()).toThrow('config/config.json');
    vi.stubGlobal('LoadResourceFile', () => '{');
    expect(() => loadProfiles()).toThrow('JSON inválido');
    vi.stubGlobal('LoadResourceFile', () => JSON.stringify({ ...DEFAULT_CONFIG, physicsMs: Number.POSITIVE_INFINITY }));
    expect(() => loadClientConfig()).toThrow('physicsMs');
    vi.stubGlobal('LoadResourceFile', () => JSON.stringify(VEHICLE_PROFILES));
    expect(loadProfiles()).toEqual(VEHICLE_PROFILES);
  });
});
