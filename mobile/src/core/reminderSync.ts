import { ApiClient } from './client.ts';
import { ReminderError, type ReminderPlan } from './reminders.ts';
import type { PrivateStorage } from './types';

type Delivery = {
  platform: 'android' | 'ios' | 'other';
  configure(
    plan: ReminderPlan,
    title: string,
    body: string,
    ask: boolean,
    current: () => boolean,
  ): Promise<boolean>;
  clear(): Promise<void>;
  remoteConfigured(): boolean;
  enableRemote(ask: boolean): Promise<boolean>;
};
export type ReminderMode = 'off' | 'local' | 'remote' | 'denied' | 'stale';

/** Serializes the entire read/apply/preferences transaction, including foreground refreshes. */
export class ReminderSync {
  private tail: Promise<unknown> = Promise.resolve();
  private api: ApiClient;
  private storage: PrivateStorage;
  private delivery: Delivery;
  constructor(api: ApiClient, storage: PrivateStorage, delivery: Delivery) {
    this.api = api;
    this.storage = storage;
    this.delivery = delivery;
  }
  sync(title: string, body: string, ask = false): Promise<ReminderMode> {
    const session = this.api.current(),
      epoch = this.api.epoch();
    const current = () =>
      this.api.epoch() === epoch && this.api.current()?.userId === session?.userId;
    const run = this.tail.then(async (): Promise<ReminderMode> => {
      if (!session || session.role !== 'patient' || !current()) return 'stale';
      const key = 'reminders-' + session.userId;
      if (!ask && (await this.storage.get(key)) !== 'true') return 'off';
      const plan = await this.api.request<ReminderPlan>('/api/reminder-plan');
      if (!current()) return 'stale';
      if (plan.patientId !== session.userId) throw new ReminderError('remindersUnavailable');
      if (this.delivery.platform === 'ios' && plan.iosRequiresPush) {
        // Old local alarms may no longer match the changed course. Do not retain a partial plan.
        await this.delivery.clear();
        if (!current()) return 'stale';
        const capability = await this.api.request<{ enabled: boolean }>(
          '/api/push-devices/capabilities',
        );
        if (!this.delivery.remoteConfigured() || !capability.enabled)
          throw new ReminderError('remindersRequirePush');
        if (!current()) return 'stale';
        if (!(await this.delivery.enableRemote(ask))) return 'denied';
        if (!current()) return 'stale';
        await this.storage.set('push-' + session.userId, 'true');
        await this.storage.set(key, 'true');
        return current() ? 'remote' : 'stale';
      }
      if ((await this.storage.get('push-' + session.userId)) === 'true') {
        if (!current()) return 'stale';
        await this.api.request('/api/push-devices/preferences', 'PUT', {
          medicationEnabled: false,
        });
        await this.storage.remove('push-' + session.userId);
      }
      if (!current()) return 'stale';
      if (!(await this.delivery.configure(plan, title, body, ask, current))) return 'denied';
      if (!current()) return 'stale';
      await this.storage.set(key, 'true');
      return current() ? 'local' : 'stale';
    });
    this.tail = run.catch(() => {});
    return run;
  }
  disable(): Promise<void> {
    const session = this.api.current(),
      epoch = this.api.epoch();
    const run = this.tail.then(async () => {
      if (!session || this.api.epoch() !== epoch) return;
      // If remote revoke fails, report failure instead of claiming that remote delivery stopped.
      if ((await this.storage.get('push-' + session.userId)) === 'true')
        await this.api.request('/api/push-devices/preferences', 'PUT', {
          medicationEnabled: false,
        });
      if (this.api.epoch() !== epoch) return;
      await this.delivery.clear();
      await this.storage.remove('reminders-' + session.userId);
      await this.storage.remove('push-' + session.userId);
    });
    this.tail = run.catch(() => {});
    return run;
  }
}
