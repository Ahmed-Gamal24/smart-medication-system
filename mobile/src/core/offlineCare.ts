import { ApiClient, ApiError } from './client.ts';
import { localDate } from './dates.ts';
import type { Occurrence, PatientProfile, PrivateStorage, Session, Treatment, User } from './types';

export type CareSnapshot = {
  version: 1;
  owner: string;
  savedAt: string;
  user: User;
  profile: PatientProfile | null;
  treatments: Treatment[];
  occurrences: Occurrence[];
};
export type SavedRead<T> = { data: T; savedAt: string };
type Manifest = { revision: string; count: number };
const CHUNK = 400,
  MAX_CHARS = 524288;

/** Patient-owned, encrypted by the platform PrivateStorage adapter. Publish only complete snapshots. */
export class OfflineCare {
  private tail: Promise<unknown> = Promise.resolve();
  private flight: { owner: string; epoch: number; promise: Promise<CareSnapshot> } | null = null;
  private memory = new Map<string, CareSnapshot>();
  private storage: PrivateStorage;
  constructor(storage: PrivateStorage) {
    this.storage = storage;
  }
  private key(owner: string) {
    return 'offline-care-' + owner;
  }
  private transaction<T>(work: () => Promise<T>): Promise<T> {
    const result = this.tail.then(work);
    this.tail = result.catch(() => {});
    return result;
  }
  load(owner: string): Promise<CareSnapshot | null> {
    return this.transaction(async () => {
      if (this.memory.has(owner)) return this.memory.get(owner)!;
      try {
        const raw = await this.storage.get(this.key(owner));
        if (!raw) return null;
        const meta = JSON.parse(raw) as Manifest;
        if (
          !/^[ab]$/.test(meta.revision) ||
          !Number.isInteger(meta.count) ||
          meta.count < 1 ||
          meta.count > Math.ceil(MAX_CHARS / CHUNK)
        )
          return null;
        const parts: string[] = [];
        for (let i = 0; i < meta.count; i++) {
          const part = await this.storage.get(this.key(owner) + '-' + meta.revision + '-' + i);
          if (part === null) return null;
          parts.push(part);
        }
        const value = JSON.parse(parts.join('')) as CareSnapshot;
        if (
          value.version !== 1 ||
          value.owner !== owner ||
          value.user.id !== owner ||
          (value.profile && value.profile.userId !== owner) ||
          !Array.isArray(value.treatments) ||
          value.treatments.some((t) => t.patientId !== owner) ||
          !Array.isArray(value.occurrences) ||
          value.occurrences.some((d) => d.patientId !== owner) ||
          !Number.isFinite(Date.parse(value.savedAt))
        )
          return null;
        this.memory.set(owner, value);
        return value;
      } catch {
        return null;
      }
    });
  }
  save(value: CareSnapshot, current: () => boolean = () => true): Promise<void> {
    return this.transaction(async () => {
      if (!current()) return;
      const chars = Array.from(JSON.stringify(value));
      if (chars.length > MAX_CHARS) throw new Error('Offline care storage capacity exceeded');
      const key = this.key(value.owner),
        previous = await this.storage.get(key);
      const active = previous ? (JSON.parse(previous) as Manifest).revision : 'b';
      const revision = active === 'a' ? 'b' : 'a';
      const count = Math.ceil(chars.length / CHUNK);
      const rawSlots = await this.storage.get(key + '-slots');
      const slots: Record<string, number> = rawSlots ? JSON.parse(rawSlots) : { a: 0, b: 0 };
      slots[revision] = Math.max(slots[revision] || 0, count);
      // Record allocation before writing. Logout can remove both complete and failed writes.
      await this.storage.set(key + '-slots', JSON.stringify(slots));
      for (let i = 0; i < count; i++) {
        if (!current()) return;
        await this.storage.set(
          key + '-' + revision + '-' + i,
          chars.slice(i * CHUNK, (i + 1) * CHUNK).join(''),
        );
      }
      if (!current()) return;
      await this.storage.set(key, JSON.stringify({ revision, count }));
      this.memory.set(value.owner, value);
    });
  }
  clear(owner: string): Promise<void> {
    return this.transaction(async () => {
      this.memory.delete(owner);
      const key = this.key(owner),
        rawSlots = await this.storage.get(key + '-slots');
      await this.storage.remove(key); // Unpublish before removing either slot.
      if (!rawSlots) return;
      const slots = JSON.parse(rawSlots) as Record<string, number>;
      for (const slot of ['a', 'b']) {
        const count = slots[slot];
        if (!Number.isInteger(count) || count < 0 || count > Math.ceil(MAX_CHARS / CHUNK)) continue;
        for (let i = 0; i < count; i++) await this.storage.remove(key + '-' + slot + '-' + i);
      }
      await this.storage.remove(key + '-slots');
    });
  }
  async lookup<T>(session: Session | null, path: string): Promise<SavedRead<T> | null> {
    if (session?.role !== 'patient' || !path.startsWith('/') || path.startsWith('//')) return null;
    const snapshot = await this.load(session.userId);
    if (!snapshot) return null;
    const url = new URL(path, 'https://offline.invalid'),
      owner = session.userId;
    let data: unknown;
    if (url.pathname === '/users/' + owner) data = snapshot.user;
    else if (url.pathname === '/patients/by-user/' + owner && snapshot.profile)
      data = snapshot.profile;
    else if (url.pathname === '/api/treatments') {
      if ((url.searchParams.get('patientId') || owner) !== owner) return null;
      if (
        [...url.searchParams.keys()].some(
          (k) => !['patientId', 'status', 'limit', 'offset'].includes(k),
        )
      )
        return null;
      const status = url.searchParams.get('status'),
        limit = Number(url.searchParams.get('limit') || 50),
        offset = Number(url.searchParams.get('offset') || 0);
      if (status && !['active', 'completed', 'cancelled'].includes(status)) return null;
      if (
        !Number.isInteger(limit) ||
        limit < 1 ||
        limit > 100 ||
        !Number.isInteger(offset) ||
        offset < 0 ||
        offset > 10000
      )
        return null;
      data = snapshot.treatments
        .filter((t) => !status || t.status === status)
        .slice(offset, offset + limit);
    } else if (url.pathname.startsWith('/api/treatments/'))
      data = snapshot.treatments.find((t) => '/api/treatments/' + t.id === url.pathname);
    else if (url.pathname === '/api/dose-occurrences') {
      const date = localDate(new Date(), snapshot.profile?.timezone || 'Africa/Cairo');
      if (
        url.searchParams.get('patientId') !== owner ||
        url.searchParams.get('from') !== date ||
        url.searchParams.get('to') !== date
      )
        return null;
      const saved = snapshot.occurrences.filter((d) => d.localDate === date);
      if (
        !saved.length &&
        localDate(new Date(snapshot.savedAt), snapshot.profile?.timezone || 'Africa/Cairo') !== date
      )
        return null;
      data = saved;
    }
    return data === undefined ? null : { data: data as T, savedAt: snapshot.savedAt };
  }
  sync(api: ApiClient): Promise<CareSnapshot> {
    const session = api.current(),
      epoch = api.epoch();
    if (!session || session.role !== 'patient')
      return Promise.reject(new Error('Patient sign-in required'));
    if (this.flight?.owner === session.userId && this.flight.epoch === epoch)
      return this.flight.promise;
    const current = () => api.epoch() === epoch && api.current()?.userId === session.userId;
    const promise = (async () => {
      const user = await api.request<User>('/users/' + session.userId);
      const profile = await api
        .request<PatientProfile>('/patients/by-user/' + session.userId)
        .catch((error) => {
          if (error instanceof ApiError && error.status === 404) return null;
          throw error;
        });
      const treatments: Treatment[] = [],
        ids = new Set<string>();
      for (let offset = 0; ; offset += 20) {
        if (!current()) throw new ApiError(401, 'Account changed');
        if (offset > 10000) throw new Error('Offline treatment capacity exceeded');
        const page = await api.request<Treatment[]>(
          `/api/treatments?patientId=${session.userId}&limit=20&offset=${offset}`,
        );
        for (const row of page) {
          if (row.patientId !== session.userId || ids.has(row.id))
            throw new Error('Treatment list changed during synchronization; retry');
          ids.add(row.id);
          treatments.push(row);
        }
        if (page.length < 20) break;
      }
      const date = localDate(new Date(), profile?.timezone || 'Africa/Cairo');
      const occurrences = await api.request<Occurrence[]>(
        `/api/dose-occurrences?patientId=${session.userId}&from=${date}&to=${date}`,
      );
      const value: CareSnapshot = {
        version: 1,
        owner: session.userId,
        savedAt: new Date().toISOString(),
        user,
        profile,
        treatments,
        occurrences,
      };
      if (
        user.id !== session.userId ||
        (profile && profile.userId !== session.userId) ||
        occurrences.some((d) => d.patientId !== session.userId)
      )
        throw new Error('Offline care account mismatch');
      await this.save(value, current);
      if (!current()) throw new ApiError(401, 'Account changed');
      return value;
    })();
    this.flight = { owner: session.userId, epoch, promise };
    void promise
      .finally(() => {
        if (this.flight?.promise === promise) this.flight = null;
      })
      .catch(() => {});
    return promise;
  }
}
