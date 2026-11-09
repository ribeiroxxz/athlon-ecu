import type { Telemetry } from '../../shared/types';
export type RecordingState = 'idle' | 'recording' | 'paused' | 'stopped';
export class DataLogger {
  private samples: Telemetry[] = [];
  private state: RecordingState = 'idle';
  private last = -Infinity;
  constructor(private readonly sampleHz: number, private readonly maxSamples: number) {}
  collect(sample: Telemetry): void {
    if (this.state !== 'recording' || sample.timestamp - this.last < 1000 / this.sampleHz) return;
    this.samples.push({ ...sample }); this.last = sample.timestamp;
    if (this.samples.length >= this.maxSamples) this.state = 'stopped';
  }
  action(action: string): { state: RecordingState; samples: Telemetry[] } {
    if (action === 'start') { if (this.state !== 'paused') this.samples = []; this.state = 'recording'; this.last = -Infinity; }
    if (action === 'pause' && this.state === 'recording') this.state = 'paused';
    if (action === 'stop') this.state = 'stopped';
    if (action === 'clear') { this.state = 'idle'; this.samples = []; }
    return { state: this.state, samples: this.samples.map(s => ({ ...s })) };
  }
  hasData(): boolean { return this.samples.length > 0; }
}
