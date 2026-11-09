import type { ApiMethod, RpcRequest } from '../../shared/types';
const methods: ApiMethod[] = ['connect', 'saveCalibration', 'listMaps', 'saveMap', 'deleteMap', 'loadMap', 'setLock', 'grantAccess', 'listSessions', 'getSession', 'saveSession'];
export function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.getPrototypeOf(value) !== Object.prototype && Object.getPrototypeOf(value) !== null) throw new Error('Dados inválidos.');
  return value as Record<string, unknown>;
}
export function text(value: unknown, label: string, max = 80, min = 1): string {
  if (typeof value !== 'string' || value.trim().length < min || value.length > max || /[\x00-\x1f]/.test(value)) throw new Error(`${label} inválido.`);
  return value.trim();
}
export function integer(value: unknown, label: string, min = 0, max = 0x7fffffff): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < min || value > max) throw new Error(`${label} inválido.`);
  return value;
}
export function boolean(value: unknown): boolean {
  if (typeof value !== 'boolean') throw new Error('Estado inválido.');
  return value;
}
export function identifier(value: unknown): string {
  const id = text(value, 'Identificador', 100);
  if (!/^[A-Za-z0-9:_-]+$/.test(id) || Object.prototype.hasOwnProperty.call(Object.prototype, id)) throw new Error('Identificador inválido.');
  return id;
}
export function envelope(value: unknown): RpcRequest {
  const v = object(value);
  if (Object.keys(v).length !== 3 || Object.keys(v).some(key => !['id', 'method', 'payload'].includes(key))) throw new Error('Estrutura de requisição inválida.');
  const id = text(v.id, 'Requisição', 64);
  if (!methods.includes(v.method as ApiMethod)) throw new Error('Operação desconhecida.');
  // Bound recursively before JSON.stringify to avoid deep or huge client-controlled traversals.
  let count = 0;
  function walk(node: unknown, depth = 0): void {
    if (++count > 170000 || depth > 9) throw new Error('Requisição excessiva.');
    if (typeof node === 'string' && node.length > 1024) throw new Error('Texto excessivo.');
    if (typeof node === 'number' && !Number.isFinite(node)) throw new Error('Número inválido.');
    if (node && typeof node === 'object') {
      const entries = Object.entries(node);
      if (entries.length > 6000) throw new Error('Lista excessiva.');
      for (const [key, item] of entries) { if (key === '__proto__' || key === 'constructor' || key === 'prototype') throw new Error('Chave inválida.'); walk(item, depth + 1); }
    }
  }
  walk(v.payload);
  const payload = object(v.payload);
  integer(payload.netId, 'Veículo', 1, 65535);
  return { id, method: v.method as ApiMethod, payload };
}
