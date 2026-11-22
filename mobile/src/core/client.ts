import type { PrivateStorage, Session } from './types';

export class UserFacingError extends Error {}

export class ApiError extends Error {
  status: number;
  retryAfter: number;
  fields: string[];
  constructor(status: number, message: string, retryAfter = 0, fields: string[] = []) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.retryAfter = retryAfter;
    this.fields = fields;
  }
}

type Configuration = {
  baseURL: string;
  storage: PrivateStorage;
  fetcher?: typeof fetch;
  changed?: (session: Session | null) => void;
};

/** A single refresh flight and generation check prevent rotation races and logout resurrection. */
export class ApiClient {
  private base: string;
  private storage: PrivateStorage;
  private fetcher: typeof fetch;
  private changed: (session: Session | null) => void;
  private session: Session | null = null;
  private generation = 0;
  private refreshing: Promise<Session> | null = null;
  private storageWork: Promise<void> = Promise.resolve();
  private persist(session: Session | null, generation: number): Promise<void> {
    const operation = this.storageWork.then(async () => {
      if (generation !== this.generation) throw new ApiError(401, 'Sign in again.');
      if (session) await this.storage.set('session', JSON.stringify(session));
      else await this.storage.remove('session');
    });
    this.storageWork = operation.catch(() => {});
    return operation;
  }
  constructor(configuration: Configuration) {
    this.base = configuration.baseURL.replace(/\/+$/, '');
    this.storage = configuration.storage;
    this.fetcher = configuration.fetcher ?? fetch;
    this.changed = configuration.changed ?? (() => {});
  }
  current(): Session | null {
    return this.session;
  }
  epoch(): number {
    return this.generation;
  }
  async restore(): Promise<void> {
    const stored = await this.storage.get('session');
    if (!stored) return;
    try {
      const session: Session = JSON.parse(stored);
      if (!session.userId || !session.accessToken || !session.refreshToken)
        throw new Error('Invalid session');
      this.session = session;
      this.changed(session);
    } catch {
      await this.clear();
    }
  }
  async authenticate(path: '/auth/login' | '/auth/register', body: unknown): Promise<Session> {
    // A failed explicit reauthentication must not erase the patient's offline identity,
    // cached records or alarms. Network reads remain blocked until a new sign-in succeeds.
    const retained =
      path === '/auth/login' &&
      this.session?.role === 'patient' &&
      this.session.reauthenticationRequired
        ? this.session
        : null;
    const generation = ++this.generation;
    this.session = retained;
    this.refreshing = null;
    this.changed(retained);
    await this.persist(retained, generation);
    const session = await this.send<Session>(path, 'POST', body);
    if (generation !== this.generation) throw new ApiError(401, 'Sign in again.');
    await this.persist(session, generation);
    if (generation !== this.generation) throw new ApiError(401, 'Sign in again.');
    this.session = session;
    this.changed(session);
    return session;
  }
  async clear(expectedGeneration = this.generation): Promise<void> {
    if (expectedGeneration !== this.generation) return;
    const generation = ++this.generation;
    this.session = null;
    this.refreshing = null;
    this.changed(null);
    await this.persist(null, generation);
  }
  async logout(): Promise<void> {
    const generation = this.generation;
    try {
      if (this.session) await this.request('/auth/logout', 'POST');
    } catch (error) {
      if (this.generation === generation) throw error;
    } finally {
      await this.clear(generation);
    }
  }
  async publicRequest<T>(path: string, body: unknown): Promise<T> {
    return this.send<T>(path, 'POST', body);
  }
  async request<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
    const before = this.session,
      generation = this.generation;
    if (!before) throw new ApiError(401, 'Sign in to continue.');
    if (before.reauthenticationRequired)
      throw new ApiError(
        0,
        'Sign in again to synchronize. Saved patient records remain available.',
      );
    try {
      const result = await this.send<T>(path, method, body, before.accessToken);
      if (generation !== this.generation)
        throw new ApiError(401, 'Account changed. Sign in again.');
      return result;
    } catch (error) {
      if (generation !== this.generation)
        throw new ApiError(401, 'Account changed. Sign in again.');
      if (!(error instanceof ApiError) || error.status !== 401) throw error;
      if (!this.session || this.session.userId !== before.userId) throw error;
      const session =
        this.session.accessToken !== before.accessToken ? this.session : await this.refresh();
      const result = await this.send<T>(path, method, body, session.accessToken);
      if (generation !== this.generation)
        throw new ApiError(401, 'Account changed. Sign in again.');
      return result;
    }
  }
  private async refresh(): Promise<Session> {
    if (this.refreshing) return this.refreshing;
    const before = this.session,
      generation = this.generation;
    if (!before) throw new ApiError(401, 'Sign in to continue.');
    const flight = (async () => {
      try {
        const session = await this.send<Session>('/auth/refresh', 'POST', {
          refreshToken: before.refreshToken,
        });
        if (generation !== this.generation) throw new ApiError(401, 'Sign in again.');
        // Persist the rotated credential before allowing any dependent API request.
        await this.persist(session, generation);
        if (generation !== this.generation) throw new ApiError(401, 'Sign in again.');
        this.session = session;
        this.changed(session);
        return session;
      } catch (error) {
        // Do not replay an ambiguously consumed refresh token. Keep the offline patient identity
        // and local alarms; a separate sign-in is required to resume network synchronization.
        if (generation === this.generation) {
          if (error instanceof ApiError && error.status === 0 && before.role === 'patient') {
            const offline = { ...before, reauthenticationRequired: true };
            await this.persist(offline, generation);
            this.session = offline;
            this.changed(offline);
          } else await this.clear();
        }
        throw error;
      }
    })();
    this.refreshing = flight;
    try {
      return await flight;
    } finally {
      if (this.refreshing === flight) this.refreshing = null;
    }
  }
  private async send<T>(path: string, method: string, body?: unknown, token?: string): Promise<T> {
    if (!path.startsWith('/') || path.startsWith('//')) throw new Error('Invalid API path');
    const controller = new AbortController(),
      timeout = setTimeout(() => controller.abort(), 15000);
    try {
      const response = await this.fetcher(this.base + path, {
        method,
        signal: controller.signal,
        headers: {
          Accept: 'application/json',
          ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
          ...(token ? { Authorization: 'Bearer ' + token } : {}),
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
      if (!response.ok) {
        let fields: string[] = [];
        let detail =
          response.status >= 500
            ? 'The service is temporarily unavailable.'
            : 'Unable to complete this request.';
        if (response.status < 500) {
          try {
            const problem = await response.json();
            if (typeof problem.detail === 'string') detail = problem.detail;
            if (problem.errors && typeof problem.errors === 'object')
              fields = Object.keys(problem.errors).slice(0, 30);
          } catch {
            /* No diagnostics are shown to users. */
          }
        }
        throw new ApiError(
          response.status,
          detail,
          Number(response.headers.get('Retry-After')) || 0,
          fields,
        );
      }
      if (response.status === 204) return undefined as T;
      return (await response.json()) as T;
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(0, 'Unable to connect. Check your connection and try again.');
    } finally {
      clearTimeout(timeout);
    }
  }
}
