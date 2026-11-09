export type CutType = 'ignition' | 'fuel' | 'combined';
export interface GridMap { rpm: number[]; tps: number[]; values: number[][] }
export interface Calibration {
  enabled: boolean;
  fuel: GridMap;
  ignition: GridMap;
  limiter: { rpm: number; hysteresis: number; cut: CutType };
  twoStep: { enabled: boolean; rpm: number; minTps: number; maxSpeed: number; holdMs: number; cut: CutType };
  launch: { enabled: boolean; rampMs: number; endSpeed: number; minTorque: number };
  quickshifter: { enabled: boolean; cutMs: number; minRpm: number; minSpeed: number; minTps: number; torqueCut: number; recoveryMs: number; manual: boolean };
  pops: { enabled: boolean; intensity: number; frequency: number; minRpm: number; maxRpm: number; sensitivity: number; volume: number; profile: 'single' | 'trail' | 'sport' };
  closedLoop: { enabled: boolean; targetLambda: number; gain: number; maxCorrection: number; responseMs: number };
  idle: { rpm: number; minRpm: number; automatic: boolean; stability: number; temperatureCompensation: number };
  ignitionCorrection: { low: number; high: number };
}
export interface VehicleProfile {
  model: string; hash?: number; name: string; displacement: number; minRpm: number; maxRpm: number;
  idleRpm: number; stockLimiter: number; stockTopSpeed: number; stockPower: number; stockTorque: number; gears: number;
  torqueCurve: [number, number][];
  features: { twoStep: boolean; launch: boolean; quickshifter: boolean; pops: boolean; closedLoop: boolean };
  handling: { driveForceScale: number; inertiaScale: number };
  exhaust: 'single' | 'trail' | 'sport';
}
export interface EngineInput {
  timestamp: number; dt: number; rpm: number; tps: number; speed: number; gear: number;
  brake: boolean; engineRunning: boolean; manualShift: boolean; engineHealth: number;
}
export interface Telemetry {
  timestamp: number; rpm: number; tps: number; speed: number; gear: number; temperature: number;
  torque: number; power: number; fuel: number; advance: number; lambda: number; correction: number;
  load: number; pressure: number; limiter: boolean; twoStep: boolean; quickshifter: boolean; launch: boolean;
}
export interface EngineOutput { telemetry: Telemetry; torqueMultiplier: number; rpmTarget?: number; pop: boolean; cut: boolean }
export interface VehicleContext {
  vehicleId: string; netId: number; profile: VehicleProfile; calibration: Calibration;
  locked: boolean; canConfigure: boolean; revision: number; activeMap: string;
}
export interface MapPreset {
  id: string; name: string; description: string; model: string; calibration: Calibration;
  creator: string; createdAt: string; shared: boolean;
}
export interface LogSession {
  id: string; vehicleId: string; model: string; name: string; createdAt: string; samples: Telemetry[];
}
export interface ApiSpec {
  connect: { request: { netId: number }; response: VehicleContext };
  saveCalibration: { request: { netId: number; calibration: Calibration; revision: number }; response: VehicleContext };
  listMaps: { request: { netId: number }; response: MapPreset[] };
  saveMap: { request: { netId: number; id?: string; name: string; description: string; calibration: Calibration; shared: boolean }; response: MapPreset };
  deleteMap: { request: { netId: number; id: string }; response: null };
  loadMap: { request: { netId: number; id: string; revision: number }; response: VehicleContext };
  setLock: { request: { netId: number; locked: boolean }; response: VehicleContext };
  grantAccess: { request: { netId: number; identifier: string }; response: null };
  listSessions: { request: { netId: number }; response: LogSession[] };
  getSession: { request: { netId: number; id: string }; response: LogSession };
  saveSession: { request: { netId: number; name: string; samples: Telemetry[] }; response: LogSession };
}
export type ApiMethod = keyof ApiSpec;
export interface RpcRequest { id: string; method: ApiMethod; payload: unknown }
export type RpcResponse = { id: string; ok: true; data: unknown } | { id: string; ok: false; error: string };
export const EVENTS = { request: 'athlon_ecu:request', response: 'athlon_ecu:response', changed: 'athlon_ecu:changed' } as const;
export const LOCK_STATE = 'athlon:locked';
export interface ResourceConfig {
  command: string; key: string; physicsMs: number; telemetryMs: number; detectionMs: number;
  sampleHz: number; maxSamples: number; maxSessions: number; maxMaps: number; allowGeneric: boolean;
  persistence: 'json' | 'oxmysql'; framework: 'standalone' | 'qbcore' | 'qbox' | 'esx' | 'custom';
  requireAce: boolean; configureAce: string; adminAce: string;
}
