import { describe, expect, it } from 'vitest';
import { DataLogger } from '../client/telemetry/DataLogger';
import { analyzeSession } from '../client/telemetry/PerformanceAnalyzer';
import type { Telemetry } from '../shared/types';
const sample = (timestamp: number, speed = 0): Telemetry => ({ timestamp, speed, rpm: 5000, tps: 60, gear: 2, temperature: 85, torque: 12, power: 6.28, fuel: 100, advance: 20, lambda: 1, correction: 0, load: 0.6, pressure: 101.3, limiter: false, twoStep: false, quickshifter: false, launch: false });
describe('datalogger amostrado e limitado', () => {
  it('pausa sem duplicar dados e para quando atinge limite', () => {
    const log = new DataLogger(10, 3);
    log.action('start'); log.collect(sample(0)); log.collect(sample(10)); log.collect(sample(100));
    log.action('pause'); log.collect(sample(200));
    expect(log.action('status').samples).toHaveLength(2);
    log.action('start'); log.collect(sample(300)); log.collect(sample(400));
    expect(log.action('status').state).toBe('stopped');
    expect(log.action('status').samples).toHaveLength(3);
    log.action('clear'); expect(log.hasData()).toBe(false);
  });
  it('calcula aceleração somente com passagem documentada por baixa velocidade', () => {
    expect(analyzeSession([sample(0, 0), sample(2000, 50), sample(5000, 100)]).zeroToHundred).toBe(5);
    expect(analyzeSession([sample(0, 80), sample(2000, 100)]).zeroToHundred).toBeNull();
  });
});
