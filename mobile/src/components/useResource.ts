import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { useApp } from '../AppContext';
export function useResource<T>(path: string | null, dependency: number = 0) {
  const { api, session } = useApp();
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
  }>({ key: '', data: null, error: null, loading: false });
  useEffect(() => {
    let active = true;
    if (!path) return;
    setResult({ key, data: null, error: null, loading: true });
    api
      .request<T>(path)
      .then((data) => {
        if (active) setResult({ key, data, error: null, loading: false });
      })
      .catch((error) => {
        if (active) setResult({ key, data: null, error, loading: false });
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
    reload: () => setRevision((v) => v + 1),
  };
}
