import type { Calibration } from '../../shared/types';
import { sendNui } from '../utils/NativeWrapper';
export class ExhaustAudioController {
  play(config: Calibration['pops']): void {
    // Original procedural Web Audio, no third-party samples or unlicensed sound assets.
    sendNui({ type: 'audio', profile: config.profile, volume: config.volume, intensity: config.intensity });
  }
}
