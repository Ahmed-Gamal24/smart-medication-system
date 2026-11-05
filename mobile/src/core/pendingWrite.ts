import type { PrivateStorage } from './types.ts';
export type PendingWrite = {
  id: string;
  path: string;
  body: Record<string, unknown>;
  context?: { patientId: string; patientName: string };
};
/** Secure-store sized chunks; publish the manifest only after every chunk is durable. */
export class PendingWriteStore {
  private storage: PrivateStorage;
  private work: Promise<void> = Promise.resolve();
  private serialize<T>(operation: () => Promise<T>): Promise<T> {
    const result = this.work.then(operation);
    this.work = result.then(
      () => {},
      () => {},
    );
    return result;
  }
  constructor(storage: PrivateStorage) {
    this.storage = storage;
  }
  private key(owner: string, kind: string) {
    return 'pending-write-' + owner + '-' + kind;
  }
  async read(owner: string, kind: string): Promise<PendingWrite | null> {
    const raw = await this.storage.get(this.key(owner, kind));
    if (!raw) return null;
    const meta = JSON.parse(raw) as { id: string; count: number; resolved?: boolean };
    if (
      !/^[0-9a-f-]{36}$/i.test(meta.id) ||
      !Number.isInteger(meta.count) ||
      meta.count < 1 ||
      meta.count > 128
    )
      throw new Error('Invalid saved draft');
    if (meta.resolved) return null;
    const parts = await Promise.all(
      Array.from({ length: meta.count }, (_, i) =>
        this.storage.get(this.key(owner, kind) + '-' + meta.id + '-' + i),
      ),
    );
    if (parts.some((part) => part === null))
      throw new Error('The saved command is incomplete. Do not repeat it as a new command.');
    const command = JSON.parse(parts.join('')) as PendingWrite;
    if (command.id !== meta.id || command.body.eventId !== meta.id)
      throw new Error('Invalid saved command');
    return command;
  }
  save(owner: string, kind: string, command: PendingWrite): Promise<PendingWrite> {
    return this.serialize(() => this.saveNow(owner, kind, command));
  }
  private async saveNow(owner: string, kind: string, command: PendingWrite): Promise<PendingWrite> {
    const existing = await this.read(owner, kind);
    if (existing) return existing;
    const chars = Array.from(JSON.stringify(command));
    const count = Math.ceil(chars.length / 500);
    if (count > 128) throw new Error('Shorten this draft before saving.');
    for (let i = 0; i < count; i++)
      await this.storage.set(
        this.key(owner, kind) + '-' + command.id + '-' + i,
        chars.slice(i * 500, (i + 1) * 500).join(''),
      );
    await this.storage.set(this.key(owner, kind), JSON.stringify({ id: command.id, count }));
    return command;
  }
  clear(owner: string, kind: string) {
    return this.serialize(() => this.clearNow(owner, kind));
  }
  private async clearNow(owner: string, kind: string) {
    const key = this.key(owner, kind),
      raw = await this.storage.get(key);
    if (!raw) return;
    const meta = JSON.parse(raw) as { id: string; count: number; resolved?: boolean };
    // Resolve durably before cleanup. If this write fails, the original command remains
    // readable and a retry reuses its event ID. Cleanup failures must not turn a committed
    // response into a new command after a restart.
    await this.storage.set(key, JSON.stringify({ ...meta, resolved: true }));
    await Promise.allSettled(
      Array.from({ length: meta.count }, (_, i) =>
        this.storage.remove(key + '-' + meta.id + '-' + i),
      ),
    );
    await this.storage.remove(key).catch(() => {});
  }
}
