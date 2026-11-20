import { ApiClient } from './client.ts';
import { OfflineQueue } from './offlineQueue.ts';
import type { AlarmDose, Occurrence, QueuedConfirmation } from './types';

export type NativeConfirmation = AlarmDose & {
  patientId: string;
  eventId: string;
  takenAt: string;
};
export type AlarmConfirmationStore = {
  pending(owner: string): Promise<NativeConfirmation[]>;
  acknowledge(owner: string, event: string): Promise<void>;
};
export function matchesConfirmation(item: QueuedConfirmation, dose: Occurrence) {
  return item.alarm
    ? item.alarm.scheduleId === dose.scheduleId && item.alarm.localDate === dose.localDate
    : item.occurrenceId === dose.id;
}
export function confirmationRequest(item: QueuedConfirmation) {
  return item.alarm
    ? {
        path: '/api/dose-occurrences/confirm-alarm',
        body: { ...item.alarm, eventId: item.body.eventId, takenAt: item.body.takenAt },
      }
    : { path: '/api/dose-occurrences/' + item.occurrenceId + '/confirm', body: item.body };
}

/** Import before acknowledgement; the same event survives crashes, retries and expired access tokens. */
export class AlarmConfirmationSync {
  private work: Promise<unknown> = Promise.resolve();
  private api: ApiClient;
  private queue: OfflineQueue;
  private native: AlarmConfirmationStore;
  private dismiss: (dose: Occurrence) => Promise<void>;
  constructor(
    api: ApiClient,
    queue: OfflineQueue,
    native: AlarmConfirmationStore,
    dismiss: (dose: Occurrence) => Promise<void>,
  ) {
    this.api = api;
    this.queue = queue;
    this.native = native;
    this.dismiss = dismiss;
  }
  sync(): Promise<boolean> {
    const session = this.api.current(),
      epoch = this.api.epoch();
    const current = () =>
      this.api.epoch() === epoch && this.api.current()?.userId === session?.userId;
    const result = this.work.then(async () => {
      if (!session || session.role !== 'patient' || !current()) return false;
      const pending = await this.native.pending(session.userId);
      const changed = pending.length > 0 || (await this.queue.list(session.userId)).length > 0;
      const flush = () =>
        this.queue.flush(
          session.userId,
          async (item) => {
            const request = confirmationRequest(item);
            const dose = await this.api.request<Occurrence>(request.path, 'POST', request.body);
            if (current()) await this.dismiss(dose).catch(() => {});
            return dose;
          },
          current,
        );
      // Free capacity from older entries before importing a full native outbox.
      if (current()) await flush();
      for (const item of pending) {
        if (!current()) return false;
        if (item.patientId !== session.userId)
          throw new Error('Alarm confirmation account mismatch');
        await this.queue.enqueue(session.userId, {
          alarm: {
            scheduleId: item.scheduleId,
            localDate: item.localDate,
            scheduledAt: item.scheduledAt,
          },
          body: { eventId: item.eventId, status: 'taken', takenAt: item.takenAt },
          createdAt: item.takenAt,
        });
        if (!current()) return false;
        await this.native.acknowledge(session.userId, item.eventId);
      }
      if (!current()) return false;
      if (pending.length > 0) await flush();
      return changed;
    });
    this.work = result.catch(() => {});
    return result;
  }
}
