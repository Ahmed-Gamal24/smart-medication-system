import test from 'node:test';
import assert from 'node:assert/strict';
import { iosRequests, dismissalFor, type ReminderPlan } from '../src/core/reminders.ts';
import { ReminderSync } from '../src/core/reminderSync.ts';
import { ApiClient } from '../src/core/client.ts';
import type { Session } from '../src/core/types.ts';

const rule = {
  scheduleId: 'slot',
  time: '08:15:30',
  frequency: 'daily' as const,
  days: [],
  startDate: '2026-10-19',
  endDate: null,
  notBefore: '2026-10-19T00:00:00Z',
};
const base: ReminderPlan = {
  patientId: 'patient',
  timezone: 'Africa/Cairo',
  generatedAt: '2026-10-19T00:00:00Z',
  rules: [rule],
  dismissals: [],
  iosNotifications: [],
  iosRepeats: [rule],
  iosRequiresPush: false,
};
test('iOS chronic daily and ISO weekday reminders recur in the patient timezone, not as 24-hour intervals', () => {
  const daily = iosRequests(base);
  assert.equal(daily.repeats.length, 1);
  assert.equal(daily.repeats[0].hour, 8);
  assert.equal(daily.repeats[0].second, 30);
  assert.equal(daily.repeats[0].weekday, undefined);
  const week = iosRequests({
    ...base,
    iosRepeats: [{ ...rule, frequency: 'specific_days', days: [1, 7] }],
  });
  assert.deepEqual(
    week.repeats.map((n) => n.weekday),
    [2, 1],
  );
});
test('finite iOS dates preserve all future doses and cannot silently overflow', () => {
  const iosNotifications = Array.from({ length: 60 }, (_, i) => ({
    scheduleId: 'slot',
    localDate: `date-${i}`,
    at: '2026-10-20T08:00:00Z',
  }));
  assert.equal(iosRequests({ ...base, iosRepeats: [], iosNotifications }).dates.length, 60);
  assert.throws(() => iosRequests({ ...base, iosNotifications }), { code: 'remindersRequirePush' });
  assert.throws(() => iosRequests({ ...base, iosRequiresPush: true }), {
    code: 'remindersRequirePush',
  });
});
test('dismissing a dose targets its account, schedule and calendar date', () => {
  assert.deepEqual(
    dismissalFor({ patientId: 'owner', scheduleId: 'slot', localDate: '2026-10-19' }),
    { owner: 'owner', schedule: 'slot', date: '2026-10-19' },
  );
  assert.notEqual(iosRequests(base).repeats[0].id, 'dose-slot-2026-10-19');
});

function setup(platform: 'android' | 'ios' = 'android') {
  const values = new Map<string, string>();
  const storage = {
    get: async (key: string) => values.get(key) ?? null,
    set: async (key: string, value: string) => {
      values.set(key, value);
    },
    remove: async (key: string) => {
      values.delete(key);
    },
  };
  const calls: string[] = [];
  const gate: { read?: () => Promise<void> } = {};
  let plan = base,
    allowed = true,
    capability = true;
  const api = new ApiClient({
    baseURL: 'https://test.invalid',
    storage,
    fetcher: async (input, init) => {
      const path = String(input).replace('https://test.invalid', '');
      calls.push((init?.method || 'GET') + ' ' + path);
      if (path === '/auth/login')
        return Response.json({
          userId: 'patient',
          role: 'patient',
          accessToken: 'access',
          refreshToken: 'refresh',
          emailVerified: true,
        } satisfies Partial<Session>);
      if (path === '/api/reminder-plan') {
        await gate.read?.();
        return Response.json(plan);
      }
      if (path === '/api/push-devices/capabilities') return Response.json({ enabled: capability });
      return new Response(null, { status: 204 });
    },
  });
  const sync = new ReminderSync(api, storage, {
    platform,
    configure: async (plan, title, body, ask, current) => {
      assert.equal(current(), true);
      calls.push('configure:' + plan.patientId);
      return allowed;
    },
    clear: async () => {
      calls.push('clear');
    },
    remoteConfigured: () => true,
    enableRemote: async () => {
      calls.push('remote');
      return allowed;
    },
  });
  return {
    api,
    values,
    sync,
    calls,
    gate,
    setPlan: (p: ReminderPlan) => {
      plan = p;
    },
    setAllowed: (v: boolean) => {
      allowed = v;
    },
    setCapability: (v: boolean) => {
      capability = v;
    },
  };
}
test('one opt-in saves the preference; foreground sync refreshes a full plan without asking again', async () => {
  const s = setup();
  await s.api.authenticate('/auth/login', {});
  assert.equal(await s.sync.sync('title', 'body'), 'off');
  assert.equal(await s.sync.sync('title', 'body', true), 'local');
  assert.equal(s.values.get('reminders-patient'), 'true');
  assert.equal(await s.sync.sync('title', 'body'), 'local');
  assert.equal(s.calls.filter((c) => c === 'GET /api/reminder-plan').length, 2);
});
test('denied notification access cannot save a successful opt-in', async () => {
  const s = setup();
  await s.api.authenticate('/auth/login', {});
  s.setAllowed(false);
  assert.equal(await s.sync.sync('title', 'body', true), 'denied');
  assert.equal(s.values.has('reminders-patient'), false);
});
test('an account/session change during a read prevents scheduling and saving its old preference', async () => {
  const s = setup();
  await s.api.authenticate('/auth/login', {});
  let release!: () => void, entered!: () => void;
  const started = new Promise<void>((resolve) => {
    entered = resolve;
  });
  s.gate.read = () => {
    entered();
    return new Promise<void>((resolve) => {
      release = resolve;
    });
  };
  const flight = s.sync.sync('title', 'body', true);
  await started;
  await s.api.clear();
  release();
  await assert.rejects(flight);
  assert.equal(
    s.calls.some((c) => c.startsWith('configure')),
    false,
  );
  assert.equal(s.values.has('reminders-patient'), false);
});
test('concurrent refreshes serialize complete reads and plan replacement', async () => {
  const s = setup();
  await s.api.authenticate('/auth/login', {});
  await Promise.all([s.sync.sync('title', 'body', true), s.sync.sync('title', 'body', true)]);
  assert.deepEqual(s.calls.slice(1), [
    'GET /api/reminder-plan',
    'configure:patient',
    'GET /api/reminder-plan',
    'configure:patient',
  ]);
});
test('oversized iOS courses use configured remote delivery rather than claiming partial local success', async () => {
  const s = setup('ios');
  await s.api.authenticate('/auth/login', {});
  s.setPlan({ ...base, iosRequiresPush: true });
  assert.equal(await s.sync.sync('title', 'body', true), 'remote');
  assert.equal(s.values.get('push-patient'), 'true');
  assert.equal(
    s.calls.some((c) => c.startsWith('configure')),
    false,
  );
});
test('without a remote provider, oversized iOS courses clear stale local alarms and report the requirement', async () => {
  const s = setup('ios');
  await s.api.authenticate('/auth/login', {});
  s.setPlan({ ...base, iosRequiresPush: true });
  s.setCapability(false);
  await assert.rejects(s.sync.sync('title', 'body', true), { code: 'remindersRequirePush' });
  assert.equal(s.values.has('reminders-patient'), false);
  assert.ok(s.calls.includes('clear'));
});
test('moving from remote to local disables medication push while retaining care request delivery', async () => {
  const s = setup();
  await s.api.authenticate('/auth/login', {});
  s.values.set('push-patient', 'true');
  await s.sync.sync('title', 'body', true);
  assert.ok(
    s.calls.indexOf('PUT /api/push-devices/preferences') < s.calls.indexOf('configure:patient'),
  );
  assert.equal(s.values.has('push-patient'), false);
  await s.sync.disable();
  assert.equal(s.values.has('reminders-patient'), false);
  assert.equal(s.calls.at(-1), 'clear');
});
test('a mismatched patient snapshot cannot arm reminders', async () => {
  const s = setup();
  await s.api.authenticate('/auth/login', {});
  s.setPlan({ ...base, patientId: 'another' });
  await assert.rejects(s.sync.sync('title', 'body', true), { code: 'remindersUnavailable' });
  assert.equal(
    s.calls.some((c) => c.startsWith('configure')),
    false,
  );
});

test('turning off local reminders works offline and removes the saved opt-in', async () => {
  const s = setup();
  await s.api.authenticate('/auth/login', {});
  await s.sync.sync('title', 'body', true);
  const before = s.calls.length;
  await s.sync.disable();
  assert.deepEqual(s.calls.slice(before), ['clear']);
  assert.equal(s.values.has('reminders-patient'), false);
});
