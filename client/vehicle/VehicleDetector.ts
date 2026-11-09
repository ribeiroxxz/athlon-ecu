import { exists, profileFor } from '../utils/NativeWrapper';
import type { VehicleProfile } from '../../shared/types';

export class VehicleDetector {
  constructor(private readonly profiles: VehicleProfile[], private readonly allowGeneric: boolean) {}
  current(): { vehicle: number; netId: number; profile: VehicleProfile } | undefined {
    const ped = PlayerPedId();
    const vehicle = GetVehiclePedIsIn(ped, false);
    if (!exists(vehicle) || GetPedInVehicleSeat(vehicle, -1) !== ped || !NetworkGetEntityIsNetworked(vehicle)) return;
    const profile = profileFor(vehicle, this.profiles, this.allowGeneric);
    if (!profile) return;
    return { vehicle, netId: NetworkGetNetworkIdFromEntity(vehicle), profile };
  }
}
