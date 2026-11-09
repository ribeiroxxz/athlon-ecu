import { mkdir, open, readFile, rename } from 'node:fs/promises';
import { dirname } from 'node:path';
import { emptyDatabase, type DatabaseState, type StorageAdapter } from './Database';

/** Embedded document database. One serialized writer, atomic replacement, fsync before rename. */
export class JsonStorage implements StorageAdapter {
  constructor(private readonly file: string) {}
  async load(): Promise<DatabaseState> {
    try {
      const value: unknown = JSON.parse(await readFile(this.file, 'utf8'));
      if (!value || typeof value !== 'object' || (value as DatabaseState).version !== 1 || !(value as DatabaseState).vehicles || !(value as DatabaseState).maps || !(value as DatabaseState).sessions) throw new Error('Formato inválido do banco ECU; restaure um backup antes de iniciar.');
      return value as DatabaseState;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return emptyDatabase();
      throw error;
    }
  }
  async save(value: DatabaseState): Promise<void> {
    await mkdir(dirname(this.file), { recursive: true });
    const temporary = `${this.file}.tmp`;
    const handle = await open(temporary, 'w');
    try { await handle.writeFile(JSON.stringify(value)); await handle.sync(); }
    finally { await handle.close(); }
    await rename(temporary, this.file);
  }
}
