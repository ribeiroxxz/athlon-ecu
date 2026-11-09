import type { Calibration, GridMap, Telemetry, VehicleProfile } from './types';

type RecordValue = Record<string, unknown>;
function fail(path: string, reason: string): never { throw new Error(`${path}: ${reason}`); }
function object(value: unknown, keys: readonly string[], path: string): RecordValue {
  if (!value || typeof value !== 'object' || Array.isArray(value)) fail(path, 'objeto inválido');
  const record = value as RecordValue;
  const actual = Object.keys(record);
  if (actual.length !== keys.length || actual.some(key => !keys.includes(key))) fail(path, 'estrutura inválida ou campos desconhecidos');
  for (const key of keys) if (!Object.prototype.hasOwnProperty.call(record, key)) fail(`${path}.${key}`, 'campo obrigatório');
  return record;
}
function number(value: unknown, min: number, max: number, path: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) fail(path, `valor deve estar entre ${min} e ${max}`);
  return value;
}
function boolean(value: unknown, path: string): boolean {
  if (typeof value !== 'boolean') fail(path, 'valor booleano obrigatório');
  return value;
}
function choice<T extends string>(value: unknown, values: readonly T[], path: string): T {
  if (typeof value !== 'string' || !values.includes(value as T)) fail(path, 'opção inválida');
  return value as T;
}
function axis(value: unknown, min: number, max: number, path: string): number[] {
  if (!Array.isArray(value) || value.length < 2 || value.length > 32) fail(path, 'eixo deve conter de 2 a 32 pontos');
  const result = value.map((entry, i) => number(entry, min, max, `${path}[${i}]`));
  if (result.some((entry, i) => i > 0 && entry <= result[i - 1])) fail(path, 'eixo deve ser estritamente crescente');
  return result;
}
function grid(value: unknown, profile: VehicleProfile, min: number, max: number, path: string): GridMap {
  const record = object(value, ['rpm', 'tps', 'values'], path);
  const rpm = axis(record.rpm, profile.minRpm, profile.maxRpm, `${path}.rpm`);
  const tps = axis(record.tps, 0, 100, `${path}.tps`);
  if (tps[0] !== 0 || tps[tps.length - 1] !== 100) fail(`${path}.tps`, 'eixo deve cobrir 0 a 100%');
  if (!Array.isArray(record.values) || record.values.length !== tps.length) fail(path, 'quantidade de linhas incompatível com TPS');
  const values = record.values.map((row, i) => {
    if (!Array.isArray(row) || row.length !== rpm.length) fail(path, 'quantidade de colunas incompatível com RPM');
    return row.map((entry, j) => number(entry, min, max, `${path}.values[${i}][${j}]`));
  });
  return { rpm, tps, values };
}

/** Reconstructs the accepted value; no unknown client properties survive validation. */
export function validateCalibration(value: unknown, profile: VehicleProfile): Calibration {
  const root = object(value, ['enabled', 'fuel', 'ignition', 'limiter', 'twoStep', 'launch', 'quickshifter', 'pops', 'closedLoop', 'idle', 'ignitionCorrection'], 'calibração');
  const l = object(root.limiter, ['rpm', 'hysteresis', 'cut'], 'limitador');
  const t = object(root.twoStep, ['enabled', 'rpm', 'minTps', 'maxSpeed', 'holdMs', 'cut'], 'Two Step');
  const a = object(root.launch, ['enabled', 'rampMs', 'endSpeed', 'minTorque'], 'largada');
  const q = object(root.quickshifter, ['enabled', 'cutMs', 'minRpm', 'minSpeed', 'minTps', 'torqueCut', 'recoveryMs', 'manual'], 'Quickshifter');
  const p = object(root.pops, ['enabled', 'intensity', 'frequency', 'minRpm', 'maxRpm', 'sensitivity', 'volume', 'profile'], 'escapamento');
  const c = object(root.closedLoop, ['enabled', 'targetLambda', 'gain', 'maxCorrection', 'responseMs'], 'malha fechada');
  const i = object(root.idle, ['rpm', 'minRpm', 'automatic', 'stability', 'temperatureCompensation'], 'marcha lenta');
  const correction = object(root.ignitionCorrection, ['low', 'high'], 'correção de ignição');
  const cutTypes = ['ignition', 'fuel', 'combined'] as const;
  const result: Calibration = {
    enabled: boolean(root.enabled, 'ECU ativa'),
    fuel: grid(root.fuel, profile, 60, 140, 'combustível'),
    ignition: grid(root.ignition, profile, -10, 45, 'ignição'),
    limiter: {
      rpm: number(l.rpm, profile.idleRpm + 500, profile.maxRpm, 'limitador.rpm'),
      hysteresis: number(l.hysteresis, 50, 800, 'limitador.histerese'),
      cut: choice(l.cut, cutTypes, 'limitador.corte')
    },
    twoStep: {
      enabled: boolean(t.enabled, 'Two Step.ativo'), rpm: number(t.rpm, profile.idleRpm + 500, profile.maxRpm, 'Two Step.rpm'),
      minTps: number(t.minTps, 15, 100, 'Two Step.TPS'), maxSpeed: number(t.maxSpeed, 0, 5, 'Two Step.velocidade'),
      holdMs: number(t.holdMs, 50, 3000, 'Two Step.permanência'), cut: choice(t.cut, cutTypes, 'Two Step.corte')
    },
    launch: {
      enabled: boolean(a.enabled, 'largada.ativa'), rampMs: number(a.rampMs, 150, 6000, 'largada.rampa'),
      endSpeed: number(a.endSpeed, 10, 100, 'largada.velocidade'), minTorque: number(a.minTorque, 0.2, 1, 'largada.torque inicial')
    },
    quickshifter: {
      enabled: boolean(q.enabled, 'Quickshifter.ativo'), cutMs: number(q.cutMs, 20, 250, 'Quickshifter.corte'),
      minRpm: number(q.minRpm, profile.idleRpm + 500, profile.maxRpm, 'Quickshifter.rpm'),
      minSpeed: number(q.minSpeed, 5, 100, 'Quickshifter.velocidade'), minTps: number(q.minTps, 10, 100, 'Quickshifter.TPS'),
      torqueCut: number(q.torqueCut, 0.1, 1, 'Quickshifter.corte de torque'), recoveryMs: number(q.recoveryMs, 20, 1000, 'Quickshifter.retorno'),
      manual: boolean(q.manual, 'Quickshifter.manual')
    },
    pops: {
      enabled: boolean(p.enabled, 'escapamento.ativo'), intensity: number(p.intensity, 0, 1, 'escapamento.intensidade'),
      frequency: number(p.frequency, 0.5, 12, 'escapamento.frequência'), minRpm: number(p.minRpm, profile.minRpm, profile.maxRpm, 'escapamento.rpm mínimo'),
      maxRpm: number(p.maxRpm, profile.minRpm, profile.maxRpm, 'escapamento.rpm máximo'), sensitivity: number(p.sensitivity, 5, 80, 'escapamento.sensibilidade'),
      volume: number(p.volume, 0, 1, 'escapamento.volume'), profile: choice(p.profile, ['single', 'trail', 'sport'], 'escapamento.perfil')
    },
    closedLoop: {
      enabled: boolean(c.enabled, 'malha fechada.ativa'), targetLambda: number(c.targetLambda, 0.8, 1.15, 'malha fechada.lambda'),
      gain: number(c.gain, 0.05, 2, 'malha fechada.ganho'), maxCorrection: number(c.maxCorrection, 0, 0.25, 'malha fechada.limite'),
      responseMs: number(c.responseMs, 200, 10000, 'malha fechada.resposta')
    },
    idle: {
      rpm: number(i.rpm, Math.max(900, profile.minRpm), Math.min(2500, profile.stockLimiter - 500), 'marcha lenta.rpm'),
      minRpm: number(i.minRpm, profile.minRpm, 2500, 'marcha lenta.rpm mínimo'), automatic: boolean(i.automatic, 'marcha lenta.automática'),
      stability: number(i.stability, 0, 1, 'marcha lenta.estabilidade'), temperatureCompensation: number(i.temperatureCompensation, 0, 500, 'marcha lenta.temperatura')
    },
    ignitionCorrection: { low: number(correction.low, -10, 10, 'correção.baixa'), high: number(correction.high, -10, 10, 'correção.alta') }
  };
  if (JSON.stringify(result.fuel.rpm) !== JSON.stringify(result.ignition.rpm) || JSON.stringify(result.fuel.tps) !== JSON.stringify(result.ignition.tps)) fail('mapas', 'combustível e ignição devem utilizar os mesmos eixos');
  if (result.twoStep.rpm > result.limiter.rpm) fail('Two Step', 'RPM de largada deve ser menor ou igual ao limitador');
  if (result.pops.minRpm >= result.pops.maxRpm) fail('escapamento', 'RPM mínimo deve ser menor que o máximo');
  if (result.idle.minRpm > result.idle.rpm) fail('marcha lenta', 'RPM mínimo deve ser menor ou igual ao desejado');
  for (const key of ['twoStep', 'launch', 'quickshifter', 'pops', 'closedLoop'] as const) {
    if (result[key].enabled && !profile.features[key]) fail(key, 'recurso incompatível com este modelo');
  }
  return result;
}

export function validateTelemetrySamples(value: unknown, maxSamples: number): Telemetry[] {
  if (!Array.isArray(value) || value.length < 1 || value.length > maxSamples) fail('telemetria', `sessão deve conter de 1 a ${maxSamples} amostras`);
  const keys = ['timestamp', 'rpm', 'tps', 'speed', 'gear', 'temperature', 'torque', 'power', 'fuel', 'advance', 'lambda', 'correction', 'load', 'pressure', 'limiter', 'twoStep', 'quickshifter', 'launch'];
  let previous = -1;
  return value.map((entry, index) => {
    const path = `telemetria[${index}]`;
    const sample = object(entry, keys, path);
    const result: Telemetry = {
      timestamp: number(sample.timestamp, 0, Number.MAX_SAFE_INTEGER, `${path}.timestamp`),
      rpm: number(sample.rpm, 0, 30000, `${path}.rpm`), tps: number(sample.tps, 0, 100, `${path}.TPS`),
      speed: number(sample.speed, 0, 500, `${path}.velocidade`), gear: number(sample.gear, 0, 12, `${path}.marcha`),
      temperature: number(sample.temperature, -50, 250, `${path}.temperatura`), torque: number(sample.torque, 0, 1000, `${path}.torque`),
      power: number(sample.power, 0, 1000, `${path}.potência`), fuel: number(sample.fuel, 0, 200, `${path}.combustível`),
      advance: number(sample.advance, -30, 60, `${path}.avanço`), lambda: number(sample.lambda, 0.4, 2.5, `${path}.lambda`),
      correction: number(sample.correction, -0.25, 0.25, `${path}.correção`), load: number(sample.load, 0, 1, `${path}.carga`),
      pressure: number(sample.pressure, 50, 120, `${path}.pressão`), limiter: boolean(sample.limiter, `${path}.limitador`),
      twoStep: boolean(sample.twoStep, `${path}.Two Step`), quickshifter: boolean(sample.quickshifter, `${path}.Quickshifter`), launch: boolean(sample.launch, `${path}.largada`)
    };
    if (!Number.isInteger(result.gear)) fail(`${path}.marcha`, 'marcha deve ser inteira');
    if (result.timestamp < previous) fail(path, 'timestamps devem ser crescentes');
    previous = result.timestamp;
    return result;
  });
}
