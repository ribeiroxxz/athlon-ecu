import { EngineSimulation } from '../ecu/EngineSimulation';
import { VehicleDetector } from './VehicleDetector';
import { VehiclePhysics } from './VehiclePhysics';
import { DataLogger } from '../telemetry/DataLogger';
import { ExhaustAudioController } from '../audio/ExhaustAudioController';
import { NuiController } from '../nui/NuiController';
import { RpcClient } from '../nui/RpcClient';
import { controlling, exists, notify, readEngineInput, sendNui } from '../utils/NativeWrapper';
import type { ApiMethod, ApiSpec, ResourceConfig, VehicleContext } from '../../shared/types';

const METHODS: ApiMethod[] = ['connect','saveCalibration','listMaps','saveMap','deleteMap','loadMap','setLock','grantAccess','listSessions','getSession','saveSession'];
export class VehicleController {
  private vehicle = 0;
  private model = 0;
  private context?: VehicleContext;
  private simulation?: EngineSimulation;
  private physics = new VehiclePhysics();
  private audio = new ExhaustAudioController();
  private generation = 0;
  private connecting?: { generation: number; vehicle: number; netId: number; promise: Promise<void> };
  private connectedAt = 0;
  private retryAt = 0;
  private lastPhysics = 0;
  private lastTelemetry = 0;
  private manualShift = false;
  private physicsAttached = false;
  private lockRevision = -1;
  private openSequence = 0;
  private opening = false;
  private stopped = false;
  private loggers = new Map<string, DataLogger>();
  constructor(private readonly config: ResourceConfig, private readonly detector: VehicleDetector, private readonly rpc: RpcClient, private readonly nui: NuiController) {}
  private logger(): DataLogger {
    if (!this.context) throw new Error('ECU desconectada.');
    const id = this.context.vehicleId;
    let logger = this.loggers.get(id);
    if (!logger) {
      logger = new DataLogger(this.config.sampleHz, this.config.maxSamples);
      if (this.loggers.size >= 5) this.loggers.delete(this.loggers.keys().next().value!);
      this.loggers.set(id, logger);
    }
    return logger;
  }
  async detect(force = false): Promise<void> {
    if (this.stopped) return;
    const found = this.detector.current();
    if (!found) { if (this.vehicle || this.connecting) this.detach(); this.physics.retryRestorations(); return; }
    if (this.vehicle && (found.vehicle !== this.vehicle || found.netId !== this.context?.netId || GetEntityModel(found.vehicle) !== this.model)) this.detach();
    if (this.connecting && (this.connecting.vehicle !== found.vehicle || this.connecting.netId !== found.netId)) this.detach();
    if (this.connecting) {
      await this.connecting.promise;
      if (force && !this.context && !this.stopped) await this.detect(true);
      return;
    }
    const now = GetGameTimer();
    if (!force && now < this.retryAt) return;
    if (this.context && !force && now - this.connectedAt < 5000) {
      if (this.context.calibration.enabled && !this.physicsAttached && controlling(this.vehicle)) this.attachPhysics();
      return;
    }
    const token = this.generation;
    const attempt = { generation: token, vehicle: found.vehicle, netId: found.netId, promise: Promise.resolve() };
    attempt.promise = (async () => {
      try {
        const context = await Promise.resolve().then(() => this.rpc.request('connect', { netId: found.netId }));
        const current = this.detector.current();
        if (this.stopped || token !== this.generation || !current || current.vehicle !== found.vehicle || current.netId !== found.netId) return;
        this.vehicle = found.vehicle; this.model = GetEntityModel(found.vehicle); this.connectedAt = GetGameTimer();
        this.acceptContext(context);
      } catch (error) {
        if (!this.stopped && token === this.generation) {
          if (this.context) this.detach();
          this.retryAt = GetGameTimer() + 5000;
          if (force) throw error;
        }
      } finally { if (this.connecting === attempt) this.connecting = undefined; }
    })();
    this.connecting = attempt;
    await attempt.promise;
  }
  acceptContext(context: VehicleContext): void {
    if (this.stopped || !this.vehicle || !exists(this.vehicle) || GetEntityModel(this.vehicle) !== this.model || context.netId !== NetworkGetNetworkIdFromEntity(this.vehicle)) return;
    const expectedHash = (context.profile.hash ?? GetHashKey(context.profile.model)) >>> 0;
    if (expectedHash !== (this.model >>> 0)) return;
    const previous = this.context;
    const sameIdentity = previous?.vehicleId === context.vehicleId;
    if (sameIdentity && context.revision < Math.max(previous!.revision, this.lockRevision)) return;
    const profileChanged = !!previous && JSON.stringify(previous.profile) !== JSON.stringify(context.profile);
    const changed = !previous || context.revision !== previous.revision || !sameIdentity || profileChanged;
    if (previous && (!sameIdentity || profileChanged)) {
      this.logger().action('stop'); this.generation++; this.openSequence++; this.opening = false;
      this.nui.close(); this.physics.detach(); this.physicsAttached = false; this.simulation = undefined;
    }
    this.context = context;
    this.lockRevision = sameIdentity ? Math.max(this.lockRevision, context.revision) : context.revision;
    if (changed) {
      if (this.simulation) this.simulation.updateCalibration(context.calibration);
      else this.simulation = new EngineSimulation(context.profile, context.calibration);
      if (!context.calibration.enabled) { this.physics.detach(); this.physicsAttached = false; }
      else if (!this.physicsAttached && controlling(this.vehicle)) this.attachPhysics();
    }
    sendNui({ type: 'context', context });
    if (this.nui.visible && !context.canConfigure) this.nui.close();
  }
  private attachPhysics(): void {
    if (!this.context) return;
    this.physics.attach(this.vehicle, this.context.profile); this.physicsAttached = true;
  }
  updateLock(netId: number, vehicleId: string, revision: number, locked: boolean): void {
    if (this.stopped || this.context?.netId !== netId || this.context.vehicleId !== vehicleId || revision < Math.max(this.context.revision, this.lockRevision)) return;
    this.lockRevision = revision;
    // A lock notification is partial; only a full context may advance the calibration revision.
    this.context = { ...this.context, locked }; sendNui({ type: 'context', context: this.context });
  }
  frame(): void {
    if (!this.context || !this.vehicle) return;
    if (!exists(this.vehicle) || GetEntityModel(this.vehicle) !== this.model || NetworkGetNetworkIdFromEntity(this.vehicle) !== this.context.netId || GetPedInVehicleSeat(this.vehicle, -1) !== PlayerPedId()) {
      this.detach();
      return;
    }
    if (!controlling(this.vehicle)) {
      if (this.physicsAttached) { this.physics.detach(); this.physicsAttached = false; this.lastPhysics = 0; }
      return;
    }
    if (this.context.calibration.enabled && !this.physicsAttached) this.attachPhysics();
    if (this.context.locked && !this.physicsAttached) { SetVehicleEngineOn(this.vehicle, false, true, true); return; }
    this.physics.frame(this.context.locked);
  }
  physicsTick(): void {
    if (!this.context || !this.simulation || !this.context.calibration.enabled || !controlling(this.vehicle) || GetEntityModel(this.vehicle) !== this.model) return;
    const now = GetGameTimer();
    const dt = Math.min(0.1, Math.max(0.001, (now - (this.lastPhysics || now - this.config.physicsMs)) / 1000));
    this.lastPhysics = now;
    const input = readEngineInput(this.vehicle, this.context.profile, dt, this.manualShift);
    this.manualShift = false;
    if (this.context.locked) input.engineRunning = false;
    const output = this.simulation.step(input);
    this.physics.update(output);
    this.logger().collect(output.telemetry);
    if (output.pop && !this.context.locked) this.audio.play(this.context.calibration.pops);
    if (this.nui.visible && now - this.lastTelemetry >= this.config.telemetryMs) {
      this.lastTelemetry = now; sendNui({ type: 'telemetry', telemetry: output.telemetry });
    }
  }
  shift(): void { if (this.context?.calibration.quickshifter.manual) this.manualShift = true; }
  async open(): Promise<void> {
    if (this.stopped) return;
    if (this.nui.visible || this.opening) { this.openSequence++; this.opening = false; this.nui.close(); return; }
    const expected = this.detector.current();
    if (!expected) throw new Error('Entre como piloto em uma motocicleta cadastrada.');
    const detection = this.detect(true);
    const generation = this.generation;
    const sequence = ++this.openSequence;
    this.opening = true;
    try {
      await detection;
      if (this.stopped || generation !== this.generation || sequence !== this.openSequence) return;
      const current = this.detector.current();
      if (!current || current.vehicle !== expected.vehicle || current.netId !== expected.netId || this.context?.netId !== expected.netId) throw new Error('O veículo mudou. Abra a ECU novamente.');
      if (!this.context.canConfigure) throw new Error('Você não tem autorização para configurar esta motocicleta.');
      this.nui.open(this.context, this.config);
    } finally { if (sequence === this.openSequence) this.opening = false; }
  }
  async nuiRpc(data: unknown): Promise<unknown> {
    if (!this.nui.visible || !this.context?.canConfigure) throw new Error('Interface não autorizada.');
    if (!data || typeof data !== 'object') throw new Error('Requisição inválida.');
    const { method, payload } = data as { method: ApiMethod; payload?: Record<string, unknown> };
    if (!METHODS.includes(method)) throw new Error('Ação desconhecida.');
    const expected = this.context.netId;
    const generation = this.generation;
    const body = { ...(payload && typeof payload === 'object' ? payload : {}), netId: expected };
    if (method === 'saveSession') Object.assign(body, { samples: this.logger().action('status').samples });
    const response = await this.rpc.request(method, body as ApiSpec[ApiMethod]['request']);
    const current = this.detector.current();
    if (this.stopped || generation !== this.generation || expected !== this.context?.netId || !current || current.vehicle !== this.vehicle || current.netId !== expected) throw new Error('O veículo mudou. Abra a ECU novamente.');
    if (['connect','saveCalibration','loadMap','setLock'].includes(method)) this.acceptContext(response as VehicleContext);
    return response;
  }
  loggerAction(data: unknown): unknown {
    if (!this.nui.visible || !this.context?.canConfigure) throw new Error('Interface não autorizada.');
    const action = (data as { action?: unknown })?.action;
    if (typeof action !== 'string' || !['start','pause','stop','clear','status'].includes(action)) throw new Error('Ação de gravação inválida.');
    return this.logger().action(action);
  }
  detach(): void {
    if (this.context) { this.logger().action('stop'); }
    this.generation++; this.nui.close(); this.physics.detach(); this.physicsAttached = false;
    this.openSequence++; this.opening = false; this.connecting = undefined; this.retryAt = 0; this.connectedAt = 0; this.lockRevision = -1; this.manualShift = false;
    this.vehicle = 0; this.model = 0; this.context = undefined; this.simulation = undefined; this.lastPhysics = 0; this.lastTelemetry = 0;
  }
  stop(): void { this.stopped = true; this.detach(); this.physics.stop(); this.loggers.clear(); }
  reportError(error: unknown): void { if (!this.stopped) notify(error instanceof Error ? error.message : 'Falha ao acessar ECU.'); }
}
