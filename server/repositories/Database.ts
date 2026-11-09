import type { Calibration, LogSession, MapPreset } from '../../shared/types';

export interface VehicleRecord {
  id: string; owner: string; model: string; modelHash: number; plate: string;
  calibration: Calibration; locked: boolean; grants: string[]; revision: number; activeMap: string;
}
export interface DatabaseState {
  version: 1;
  vehicles: Record<string, VehicleRecord>;
  maps: Record<string, MapPreset>;
  sessions: Record<string, LogSession & { creator: string }>;
}
export const emptyDatabase = (): DatabaseState => ({ version: 1, vehicles: {}, maps: {}, sessions: {} });
export type StoredSession = LogSession & { creator: string };
export interface StorageAdapter {
  readonly lazySessions?: boolean;
  load(): Promise<DatabaseState>; save(value: DatabaseState): Promise<void>;
  loadSession?(id: string): Promise<StoredSession | undefined>;
}
export function copy<T>(value: T): T { return value === undefined ? value : JSON.parse(JSON.stringify(value)) as T; }
export function compactSessions(value: DatabaseState): DatabaseState {
  return { ...value, sessions: Object.fromEntries(Object.entries(value.sessions).map(([id, session]) => [id, { ...session, samples: [] }])) };
}

/** Writes commit only after durable adapter acknowledgement. A failed save cannot leak into the cache. */
export class Database {
  private state = emptyDatabase();
  private queue: Promise<unknown> = Promise.resolve();
  constructor(private readonly storage: StorageAdapter) {}
  async init(): Promise<void> { this.state = await this.storage.load(); }
  read<T>(fn: (state: Readonly<DatabaseState>) => T): T { return copy(fn(this.state)); }
  async session(id: string): Promise<StoredSession | undefined> {
    if (!this.state.sessions[id]) return undefined;
    return this.storage.loadSession ? this.storage.loadSession(id) : this.read(state => state.sessions[id]);
  }
  transaction<T>(fn: (state: DatabaseState) => T | Promise<T>): Promise<T> {
    const task = this.queue.then(async () => {
      const draft = copy(this.state);
      const result = await fn(draft);
      await this.storage.save(draft);
      this.state = this.storage.lazySessions ? compactSessions(draft) : draft;
      return copy(result);
    });
    this.queue = task.catch(() => undefined);
    return task;
  }
}
