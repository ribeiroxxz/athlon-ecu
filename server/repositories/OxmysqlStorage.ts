import { compactSessions, copy, emptyDatabase, type DatabaseState, type StorageAdapter, type StoredSession } from './Database';
export type SqlQuery = <T = Record<string, unknown>[]>(sql: string, parameters: unknown[]) => Promise<T>;
export type SqlStatement = { query: string; values: unknown[] };
export type SqlTransaction = (queries: SqlStatement[]) => Promise<boolean>;

/** Changed documents commit in one InnoDB transaction; telemetry never sends SQL per frame. */
export class OxmysqlStorage implements StorageAdapter {
  readonly lazySessions = true;
  private previous = emptyDatabase();
  private readonly tables = { vehicles: 'athlon_ecu_vehicles', maps: 'athlon_ecu_maps', sessions: 'athlon_ecu_sessions' } as const;
  constructor(private readonly query: SqlQuery, private readonly transaction: SqlTransaction) {}
  async load(): Promise<DatabaseState> {
    const state = emptyDatabase();
    for (const key of ['vehicles', 'maps', 'sessions'] as const) {
      const columns = key === 'sessions' ? "id, JSON_REMOVE(payload, '$.samples') AS payload" : 'id, payload';
      const rows = await this.query<{ id: string; payload: string | object }[]>(`SELECT ${columns} FROM ${this.tables[key]}`, []);
      for (const row of rows) {
        const document = typeof row.payload === 'string' ? JSON.parse(row.payload) as object : row.payload;
        (state[key] as Record<string, unknown>)[row.id] = key === 'sessions' ? { ...document, samples: [] } : document;
      }
    }
    this.previous = copy(state);
    return state;
  }
  async save(value: DatabaseState): Promise<void> {
    const statements: SqlStatement[] = [];
    for (const key of ['vehicles', 'maps', 'sessions'] as const) {
      for (const [id, document] of Object.entries(value[key])) {
        const encoded = JSON.stringify(document);
        if (encoded !== JSON.stringify(this.previous[key][id])) statements.push({ query: `INSERT INTO ${this.tables[key]} (id, payload) VALUES (?, ?) ON DUPLICATE KEY UPDATE payload = VALUES(payload)`, values: [id, encoded] });
      }
      for (const id of Object.keys(this.previous[key])) if (!value[key][id]) statements.push({ query: `DELETE FROM ${this.tables[key]} WHERE id = ?`, values: [id] });
    }
    if (statements.length && !await this.transaction(statements)) throw new Error('A transação do banco ECU falhou.');
    this.previous = copy(compactSessions(value));
  }
  async loadSession(id: string): Promise<StoredSession | undefined> {
    const rows = await this.query<{ payload: string | StoredSession }[]>('SELECT payload FROM athlon_ecu_sessions WHERE id = ? LIMIT 1', [id]);
    return !rows.length ? undefined : typeof rows[0].payload === 'string' ? JSON.parse(rows[0].payload) as StoredSession : rows[0].payload;
  }
}
