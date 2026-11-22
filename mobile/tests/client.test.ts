import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ApiClient, ApiError } from '../src/core/client.ts';
import { OfflineQueue } from '../src/core/offlineQueue.ts';
import type { PrivateStorage, Session, QueuedConfirmation } from '../src/core/types.ts';

class MemoryStorage implements PrivateStorage {
  data = new Map<string, string>();
  async get(key: string) {
    return this.data.get(key) ?? null;
  }
  async set(key: string, value: string) {
    this.data.set(key, value);
  }
  async remove(key: string) {
    this.data.delete(key);
  }
}
const session: Session = {
  accessToken: 'old',
  refreshToken: 'refresh-old',
  userId: 'patient-one',
  role: 'patient',
  emailVerified: true,
  tokenType: 'Bearer',
  expiresIn: 900,
  refreshExpiresIn: 3600,
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const deferred = () => {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
};

async function authenticated(fetcher: typeof fetch, storage = new MemoryStorage()) {
  const client = new ApiClient({
    baseURL: 'https://api.example.com',
    storage,
    fetcher: (async (url, init) => {
      if (String(url).endsWith('/auth/login')) return reply(session);
      return fetcher(url, init);
    }) as typeof fetch,
  });
  await client.authenticate('/auth/login', {});
  return { client, storage };
}

test('parallel unauthorized requests share one refresh and persist the rotated token', async () => {
  const bothUnauthorized = deferred();
  let failures = 0,
    refreshes = 0;
  const { client, storage } = await authenticated(async (url, init) => {
    if (String(url).endsWith('/auth/refresh')) {
      refreshes++;
      await bothUnauthorized.promise;
      return reply({ ...session, accessToken: 'new', refreshToken: 'refresh-new' });
    }
    if ((init?.headers as Record<string, string>).Authorization === 'Bearer old') {
      if (++failures === 2) bothUnauthorized.resolve();
      return reply({}, 401);
    }
    return reply({ ok: true });
  });
  assert.deepEqual(await Promise.all([client.request('/one'), client.request('/two')]), [
    { ok: true },
    { ok: true },
  ]);
  assert.equal(refreshes, 1);
  assert.equal(JSON.parse((await storage.get('session'))!).refreshToken, 'refresh-new');
});

test('logout during refresh cannot restore the signed-out session', async () => {
  const entered = deferred(),
    release = deferred();
  const { client, storage } = await authenticated(async (url) => {
    if (String(url).endsWith('/auth/refresh')) {
      entered.resolve();
      await release.promise;
      return reply({ ...session, accessToken: 'new' });
    }
    return reply({}, 401);
  });
  const request = client.request('/private');
  await entered.promise;
  await client.clear();
  release.resolve();
  await assert.rejects(request, ApiError);
  assert.equal(client.current(), null);
  assert.equal(await storage.get('session'), null);
});

test('an ambiguous patient refresh preserves offline identity and never replays a consumed token', async () => {
  let refreshes = 0;
  const { client } = await authenticated(async (url) => {
    if (String(url).endsWith('/auth/refresh')) {
      refreshes++;
      throw new TypeError('network failure');
    }
    return reply({}, 401);
  });
  await assert.rejects(client.request('/private'), ApiError);
  await assert.rejects(client.request('/private'), ApiError);
  assert.equal(refreshes, 1);
  assert.equal(client.current()?.reauthenticationRequired, true);
  assert.equal(client.current()?.userId, session.userId);
});

test('a permanent confirmation rejection remains visible for review, while network failures remain pending', async () => {
  const queue = new OfflineQueue(new MemoryStorage());
  const entry = {
    occurrenceId: 'dose-one',
    body: { eventId: 'event-one', status: 'taken' as const },
    createdAt: '2026-10-17T10:00:00Z',
  };
  await queue.enqueue('patient-one', entry);
  await queue.flush(
    'patient-one',
    async () => {
      throw new ApiError(0, 'offline');
    },
    () => true,
  );
  assert.deepEqual(await queue.list('patient-one'), [entry]);
  await queue.flush(
    'patient-one',
    async () => {
      throw new ApiError(409, 'already completed');
    },
    () => true,
  );
  assert.equal((await queue.list('patient-one'))[0].failureStatus, 409);
  assert.deepEqual(await queue.list('another-patient'), []);
});

test('competing queue flushes deliver an event only once with the same event ID and payload', async () => {
  const queue = new OfflineQueue(new MemoryStorage());
  let deliveries = 0;
  const entry = {
    occurrenceId: 'dose-one',
    body: { eventId: 'event-one', status: 'taken' as const, takenAt: '2026-10-17T10:00:00Z' },
    createdAt: '2026-10-17T10:00:00Z',
  };
  await queue.enqueue('patient-one', entry);
  const send = async (value: QueuedConfirmation) => {
    deliveries++;
    assert.deepEqual(value, entry);
  };
  await Promise.all([
    queue.flush('patient-one', send, () => true),
    queue.flush('patient-one', send, () => true),
  ]);
  assert.equal(deliveries, 1);
  assert.deepEqual(await queue.list('patient-one'), []);
});

test('queue synchronization stops immediately when the account changes', async () => {
  const queue = new OfflineQueue(new MemoryStorage());
  await queue.enqueue('patient-one', {
    occurrenceId: 'dose',
    body: { eventId: 'event', status: 'skipped' },
    createdAt: '2026-10-17T10:00:00Z',
  });
  await queue.flush(
    'patient-one',
    async () => {
      assert.fail('Must not deliver another account’s data');
    },
    () => false,
  );
  assert.equal((await queue.list('patient-one')).length, 1);
});

test('a late sign-out response cannot clear a newer sign-in', async () => {
  const entered = deferred(),
    release = deferred();
  const { client, storage } = await authenticated(async (url) => {
    if (String(url).endsWith('/auth/logout')) {
      entered.resolve();
      await release.promise;
      return new Response(null, { status: 204 });
    }
    return reply({});
  });
  const logout = client.logout();
  await entered.promise;
  await client.authenticate('/auth/login', {});
  release.resolve();
  await logout;
  assert.equal(client.current()?.userId, session.userId);
  assert.equal(JSON.parse((await storage.get('session'))!).refreshToken, session.refreshToken);
});

test('a response from a previous sign-in cannot be rendered after an account changes', async () => {
  const entered = deferred(),
    release = deferred();
  const { client } = await authenticated(async () => {
    entered.resolve();
    await release.promise;
    return reply({ private: 'previous account' });
  });
  const request = client.request('/medical-record');
  const rejected = assert.rejects(request, ApiError);
  await entered.promise;
  await client.authenticate('/auth/login', {});
  release.resolve();
  await rejected;
});

test('an old unauthorized response cannot start refresh during a new login', async () => {
  const entered = deferred(),
    release = deferred(),
    loginEntered = deferred(),
    loginRelease = deferred();
  let logins = 0,
    refreshes = 0;
  const storage = new MemoryStorage();
  const client = new ApiClient({
    baseURL: 'https://api.example.com',
    storage,
    fetcher: (async (url) => {
      if (String(url).endsWith('/auth/login')) {
        if (++logins === 1) return reply(session);
        loginEntered.resolve();
        await loginRelease.promise;
        return reply({ ...session, userId: 'patient-two', accessToken: 'second' });
      }
      if (String(url).endsWith('/auth/refresh')) {
        refreshes++;
        return reply(session);
      }
      entered.resolve();
      await release.promise;
      return reply({}, 401);
    }) as typeof fetch,
  });
  await client.authenticate('/auth/login', {});
  const request = client.request('/private');
  const rejected = assert.rejects(request, ApiError);
  await entered.promise;
  const login = client.authenticate('/auth/login', {});
  await loginEntered.promise;
  release.resolve();
  await rejected;
  assert.equal(refreshes, 0);
  loginRelease.resolve();
  await login;
  assert.equal(client.current()?.userId, 'patient-two');
  assert.equal(JSON.parse((await storage.get('session'))!).userId, 'patient-two');
});

test('a failed reauthentication leaves the marked patient identity and local credentials available offline', async () => {
  const storage = new MemoryStorage();
  await storage.set('session', JSON.stringify({ ...session, reauthenticationRequired: true }));
  const changed: (Session | null)[] = [];
  const api = new ApiClient({
    baseURL: 'https://api.example.com',
    storage,
    changed: (value) => changed.push(value),
    fetcher: async () => {
      throw new TypeError('Offline');
    },
  });
  await api.restore();
  await assert.rejects(api.authenticate('/auth/login', {}), ApiError);
  assert.equal(api.current()?.reauthenticationRequired, true);
  assert.equal(api.current()?.userId, session.userId);
  assert.equal(changed.includes(null), false);
  assert.equal(JSON.parse((await storage.get('session'))!).reauthenticationRequired, true);
});

test('a successful reauthentication replaces the marked session without an intermediate sign-out', async () => {
  const storage = new MemoryStorage();
  await storage.set('session', JSON.stringify({ ...session, reauthenticationRequired: true }));
  const changed: (Session | null)[] = [];
  const api = new ApiClient({
    baseURL: 'https://api.example.com',
    storage,
    changed: (value) => changed.push(value),
    fetcher: async () => reply({ ...session, accessToken: 'new' }),
  });
  await api.restore();
  await api.authenticate('/auth/login', {});
  assert.equal(api.current()?.reauthenticationRequired, undefined);
  assert.equal(api.current()?.accessToken, 'new');
  assert.equal(changed.includes(null), false);
});
