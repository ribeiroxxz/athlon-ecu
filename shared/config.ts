import { DEFAULT_CONFIG } from './defaults';
import type { ResourceConfig, VehicleProfile } from './types';

function record(value: unknown, label: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`${label}: objeto inválido.`);
  return value as Record<string, unknown>;
}
function bounded(value: unknown, min: number, max: number, label: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) throw new Error(`${label}: esperado número entre ${min} e ${max}.`);
  return value;
}
export function parseConfig(value: unknown): ResourceConfig {
  const raw = record(value, 'config.json');
  if (Object.keys(raw).some(key => !(key in DEFAULT_CONFIG))) throw new Error('config.json: campo desconhecido.');
  const config = { ...DEFAULT_CONFIG, ...raw };
  for (const [field,min,max] of [['physicsMs',10,100],['telemetryMs',50,1000],['detectionMs',250,2000],['sampleHz',1,20],['maxSamples',100,6000],['maxSessions',1,100],['maxMaps',1,200]] as const) {
    bounded(config[field], min, max, field);
    if (!Number.isInteger(config[field])) throw new Error(`${field}: esperado número inteiro.`);
  }
  for (const field of ['allowGeneric','requireAce'] as const) if (typeof config[field] !== 'boolean') throw new Error(`${field}: esperado booleano.`);
  if (!['json','oxmysql'].includes(config.persistence)) throw new Error('Adaptador de persistência inválido.');
  if (!['standalone','qbcore','qbox','esx','custom'].includes(config.framework)) throw new Error('Framework inválido.');
  for (const field of ['command','key','configureAce','adminAce'] as const) if (typeof config[field] !== 'string' || !/^[A-Za-z0-9_.+-]{1,64}$/.test(config[field])) throw new Error(`${field}: nome inválido.`);
  return config as ResourceConfig;
}
export function parseProfiles(value: unknown): VehicleProfile[] {
  if (!Array.isArray(value) || !value.length || value.length > 256) throw new Error('vehicles.json: esperado cadastro de 1 a 256 perfis.');
  const models = new Set<string>(); const hashes = new Set<number>();
  return value.map((entry, index) => {
    const p = record(entry, `perfil ${index}`);
    if (typeof p.model !== 'string' || !/^[A-Za-z0-9_-]{1,64}$/.test(p.model) || models.has(p.model)) throw new Error(`Perfil ${index}: modelo inválido ou repetido.`);
    models.add(p.model);
    if (typeof p.name !== 'string' || p.name.length < 1 || p.name.length > 80) throw new Error(`${p.model}: nome inválido.`);
    bounded(p.displacement,30,2500,'cilindrada'); bounded(p.minRpm,300,2000,'RPM mínimo'); bounded(p.idleRpm,900,2500,'lenta');
    bounded(p.maxRpm,6000,20000,'RPM máximo'); bounded(p.stockLimiter,(p.idleRpm as number)+500,p.maxRpm as number,'corte original');
    if ((p.minRpm as number) > (p.idleRpm as number)) throw new Error('RPM mínimo deve ser menor que a marcha lenta.');
    bounded(p.stockTopSpeed,30,400,'velocidade original'); bounded(p.stockPower,1,350,'potência original'); bounded(p.stockTorque,1,350,'torque original');
    bounded(p.gears,1,8,'marchas'); if (!Number.isInteger(p.gears)) throw new Error('Número de marchas inválido.');
    if (p.hash !== undefined) {
      const hash = bounded(p.hash,-2147483648,4294967295,'hash') >>> 0;
      if (!Number.isInteger(p.hash) || hashes.has(hash)) throw new Error('Hash de modelo inválido ou repetido.'); hashes.add(hash);
    }
    const features = record(p.features,'compatibilidade');
    for (const key of ['twoStep','launch','quickshifter','pops','closedLoop']) if (typeof features[key] !== 'boolean') throw new Error(`Compatibilidade ${key} inválida.`);
    const handling = record(p.handling,'handling'); bounded(handling.driveForceScale,0.9,1.1,'driveForceScale'); bounded(handling.inertiaScale,0.9,1.1,'inertiaScale');
    if (!['single','trail','sport'].includes(p.exhaust as string)) throw new Error('Perfil de escapamento inválido.');
    if (!Array.isArray(p.torqueCurve) || p.torqueCurve.length < 2 || p.torqueCurve.length > 32) throw new Error('Curva de torque inválida.');
    let previous = -1;
    for (const point of p.torqueCurve) {
      if (!Array.isArray(point) || point.length !== 2) throw new Error('Ponto de torque inválido.');
      const rpm = bounded(point[0],0,p.maxRpm as number,'RPM da curva'); bounded(point[1],0,1.2,'fração de torque');
      if (rpm <= previous) throw new Error('Curva de torque deve ser estritamente crescente em RPM.'); previous = rpm;
    }
    return JSON.parse(JSON.stringify(p)) as unknown as VehicleProfile;
  });
}
