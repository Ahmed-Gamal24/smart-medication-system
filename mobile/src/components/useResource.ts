import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { ApiError } from '../core/client';
import { useApp } from '../AppContext';
export function useResource<T>(path: string | null, dependency: number = 0) {
  const { api, session, offlineCare } = useApp();
  const [revision, setRevision] = useState(0);
  const key = JSON.stringify([path, session?.userId, api.epoch(), revision, dependency]);
  useEffect(() => {
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'active') setRevision((value) => value + 1);
    });
    return () => listener.remove();
  }, []);
  const [result, setResult] = useState<{
    key: string;
    data: T | null;
    error: unknown;
    loading: boolean;
    offline?: boolean;
    savedAt?: string;
  }>({ key: '', data: null, error: null, loading: false });
  useEffect(() => {
    let active = true;
    if (!path) return;
    const epoch = api.epoch(),
      owner = session?.userId;
    const current = () => active && api.epoch() === epoch && api.current()?.userId === owner;
    setResult({ key, data: null, error: null, loading: true });
    let online = false;
    const saved = offlineCare?.lookup<T>(session, path).catch(() => null) ?? Promise.resolve(null);
    saved.then((cached) => {
      if (current() && cached && !online)
        setResult({
          key,
          data: cached.data,
          error: null,
          loading: false,
          offline: true,
          savedAt: cached.savedAt,
        });
    });
    api
      .request<T>(path)
      .then((data) => {
        online = true;
        if (current()) setResult({ key, data, error: null, loading: false, offline: false });
      })
      .catch(async (error) => {
        const cached = error instanceof ApiError && error.status === 0 ? await saved : null;
        online = true;
        if (current())
          setResult(
            cached
              ? {
                  key,
                  data: cached.data,
                  error: null,
                  loading: false,
                  offline: true,
                  savedAt: cached.savedAt,
                }
              : { key, data: null, error, loading: false },
          );
      });
    return () => {
      active = false;
    };
  }, [api, key]);
  const visible = !!path && result.key === key;
  return {
    data: visible ? result.data : null,
    error: visible ? result.error : null,
    loading: !!path && (!visible || result.loading),
    revision,
    offline: visible && !!result.offline,
    savedAt: visible ? result.savedAt : undefined,
    reload: () => setRevision((v) => v + 1),
  };
}
