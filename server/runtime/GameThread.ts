/** Node fs/SQL promises can resume on the Node thread. Re-enter CitizenFX before any native. */
export function gameThread<T>(fn: () => T): Promise<T> {
  return new Promise((resolve, reject) => setImmediate(() => { try { resolve(fn()); } catch (error) { reject(error); } }));
}
