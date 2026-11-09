import type { VehicleRecord } from '../repositories/Database';
export interface Actor {
  source: number; identifier: string; netId: number; entity: number; modelHash: number; plate: string;
  token: string; configureAce: boolean; admin: boolean;
}
export function isOwner(actor: Actor, vehicle: VehicleRecord): boolean { return actor.identifier === vehicle.owner; }
export function canConfigure(actor: Actor, vehicle: VehicleRecord, requireAce: boolean): boolean {
  return (!requireAce || actor.configureAce) && (isOwner(actor, vehicle) || vehicle.grants.includes(actor.identifier));
}
export function requireConfigure(actor: Actor, vehicle: VehicleRecord, requireAce: boolean): void {
  if (!canConfigure(actor, vehicle, requireAce)) throw new Error('Você não tem autorização para configurar esta motocicleta.');
}
export function requireOwner(actor: Actor, vehicle: VehicleRecord): void {
  if (!isOwner(actor, vehicle)) throw new Error('Somente o proprietário pode alterar o antifurto e as autorizações.');
}
