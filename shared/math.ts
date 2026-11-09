import type { GridMap } from './types';

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function approach(current: number, target: number, dt: number, response: number): number {
  return current + (target - current) * (1 - Math.exp(-Math.max(0, dt) / Math.max(0.001, response)));
}

function interval(axis: readonly number[], value: number): [number, number] {
  if (value <= axis[0]) return [0, 0];
  const last = axis.length - 1;
  if (value >= axis[last]) return [last - 1, 1];
  for (let index = 0; index < last; index++) {
    if (value <= axis[index + 1]) return [index, (value - axis[index]) / (axis[index + 1] - axis[index])];
  }
  return [last - 1, 1];
}

/** Rows are TPS, columns are RPM. Values outside either axis clamp to its boundary. */
export function interpolateMap(map: GridMap, rpm: number, tps: number): number {
  const [column, x] = interval(map.rpm, rpm);
  const [row, y] = interval(map.tps, tps);
  const low = map.values[row][column] * (1 - x) + map.values[row][column + 1] * x;
  const high = map.values[row + 1][column] * (1 - x) + map.values[row + 1][column + 1] * x;
  return low * (1 - y) + high * y;
}

export function interpolateCurve(curve: readonly (readonly [number, number])[], rpm: number): number {
  if (rpm <= curve[0][0]) return curve[0][1];
  for (let i = 1; i < curve.length; i++) {
    if (rpm <= curve[i][0]) {
      const t = (rpm - curve[i - 1][0]) / (curve[i][0] - curve[i - 1][0]);
      return curve[i - 1][1] + (curve[i][1] - curve[i - 1][1]) * t;
    }
  }
  return curve[curve.length - 1][1];
}
