import { ApiError } from './client.ts';
import type { PrivateStorage, QueuedConfirmation } from './types';

/** User-scoped, device-protected entries stay pending until the server acknowledges them. */
export class OfflineQueue {
  private storage: PrivateStorage;
  private work: Promise<void> = Promise.resolve();
  constructor(storage: PrivateStorage) {
    this.storage = storage;
  }
  private index(user: string): string {
    return 'queue-index-' + user;
  }
  private key(user: string, event: string): string {
    return 'queue-' + user + '-' + event;
  }
  private serialize<T>(operation: () => Promise<T>): Promise<T> {
    const result = this.work.then(operation);
    this.work = result.then(
      () => {},
      () => {},
    );
    return result;
  }
  private async ids(user: string): Promise<string[]> {
    return JSON.parse((await this.storage.get(this.index(user))) ?? '[]');
  }
  async list(user: string): Promise<QueuedConfirmation[]> {
    const entries = await Promise.all(
      (await this.ids(user)).map(async (id) => {
        const item = await this.storage.get(this.key(user, id));
        return item ? (JSON.parse(item) as QueuedConfirmation) : null;
      }),
    );
    return entries.filter((item): item is QueuedConfirmation => item !== null);
  }
  enqueue(user: string, entry: QueuedConfirmation): Promise<void> {
    return this.serialize(async () => {
      const ids = await this.ids(user);
      if (ids.includes(entry.body.eventId)) return;
      if (ids.length >= 40)
        throw new Error('Synchronize your pending confirmations before recording more.');
      await this.storage.set(this.key(user, entry.body.eventId), JSON.stringify(entry));
      await this.storage.set(this.index(user), JSON.stringify([...ids, entry.body.eventId]));
    });
  }
  remove(user: string, event: string): Promise<void> {
    return this.serialize(async () => {
      await this.storage.set(
        this.index(user),
        JSON.stringify((await this.ids(user)).filter((id) => id !== event)),
      );
      await this.storage.remove(this.key(user, event));
    });
  }
  async flush(
    user: string,
    send: (entry: QueuedConfirmation) => Promise<unknown>,
    stillCurrent: () => boolean,
  ): Promise<void> {
    // Serialize with edits and other flushes so each event has only one in-flight delivery.
    return this.serialize(async () => {
      for (const entry of await this.list(user)) {
        if (!stillCurrent()) return;
        if (entry.failureStatus) continue;
        try {
          await send(entry);
          await this.storage.set(
            this.index(user),
            JSON.stringify((await this.ids(user)).filter((id) => id !== entry.body.eventId)),
          );
          await this.storage.remove(this.key(user, entry.body.eventId));
        } catch (error) {
          if (
            !(error instanceof ApiError) ||
            error.status === 0 ||
            error.status === 401 ||
            error.status === 429 ||
            error.status >= 500
          )
            return;
          await this.storage.set(
            this.key(user, entry.body.eventId),
            JSON.stringify({ ...entry, failureStatus: error.status }),
          );
        }
      }
    });
  }
}
