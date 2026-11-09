import { EVENTS } from '../shared/types';
import type { VehicleContext } from '../shared/types';
import { loadClientConfig, loadProfiles } from './utils/NativeWrapper';
import { VehicleDetector } from './vehicle/VehicleDetector';
import { VehicleController } from './vehicle/VehicleController';
import { RpcClient } from './nui/RpcClient';
import { NuiController } from './nui/NuiController';

const config = loadClientConfig();
config.physicsMs = Math.min(100, Math.max(10, config.physicsMs));
config.telemetryMs = Math.min(1000, Math.max(50, config.telemetryMs));
config.detectionMs = Math.min(2000, Math.max(250, config.detectionMs));
config.sampleHz = Math.min(20, Math.max(1, config.sampleHz));
config.maxSamples = Math.min(6000, Math.max(100, config.maxSamples));
const rpc = new RpcClient();
const nui = new NuiController();
const controller = new VehicleController(config, new VehicleDetector(loadProfiles(), config.allowGeneric), rpc, nui);
nui.register('close', () => { nui.close(); return null; });
nui.register('rpc', data => controller.nuiRpc(data));
nui.register('logger', data => controller.loggerAction(data));
RegisterCommand(config.command, () => { void controller.open().catch(error => controller.reportError(error)); }, false);
RegisterKeyMapping(config.command, 'Abrir central de calibração ECU', 'keyboard', config.key);
RegisterCommand('ecuquickshift', () => controller.shift(), false);
RegisterKeyMapping('ecuquickshift', 'Acionar corte manual do Quickshifter ECU', 'keyboard', 'LSHIFT');
const changed = (context: VehicleContext): void => controller.acceptContext(context);
const lock = (data: { netId: number; vehicleId: string; revision: number; locked: boolean }): void => {
  if (data && Number.isInteger(data.netId) && typeof data.vehicleId === 'string' && Number.isInteger(data.revision) && typeof data.locked === 'boolean') controller.updateLock(data.netId, data.vehicleId, data.revision, data.locked);
};
onNet(EVENTS.changed, changed);
onNet('athlon_ecu:lock', lock);
const detectorTimer = setInterval(() => { void controller.detect().catch(error => controller.reportError(error)); }, config.detectionMs);
const physicsTimer = setInterval(() => controller.physicsTick(), config.physicsMs);
const tick = setTick(() => controller.frame());
on('onClientResourceStop', (resource: string) => {
  if (resource !== GetCurrentResourceName()) return;
  clearInterval(detectorTimer); clearInterval(physicsTimer); clearTick(tick);
  controller.stop(); nui.stop(); rpc.stop();
  removeEventListener(EVENTS.changed, changed); removeEventListener('athlon_ecu:lock', lock);
});
