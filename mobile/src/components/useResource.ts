import { useEffect, useState } from 'react';
import { useApp } from '../AppContext';
export function useResource<T>(path: string | null) {
  const { api, session } = useApp();
  const key = JSON.stringify([path, session?.userId]);
  const [result, setResult] = useState<{
    key: string;
    data: T | null;
    error: unknown;
    loading: boolean;
  }>({ key: '', data: null, error: null, loading: false });
  const [revision, setRevision] = useState(0);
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
  }, [api, key, revision]);
  const visible = !!path && result.key === key;
  return {
    data: visible ? result.data : null,
    error: visible ? result.error : null,
    loading: !!path && (!visible || result.loading),
    reload: () => setRevision((v) => v + 1),
  };
}
