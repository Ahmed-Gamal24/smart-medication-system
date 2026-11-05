import { useEffect, useState } from 'react';
import * as Crypto from 'expo-crypto';
import { useApp } from '../AppContext';
import { PendingWriteStore, type PendingWrite } from '../core/pendingWrite';
import { ApiError } from '../core/client';
import { privateStorage } from '../platform/storage';
const store = new PendingWriteStore(privateStorage);
export function usePendingWrite(kind: string) {
  const { api, session, report } = useApp();
  const [pending, setPending] = useState<PendingWrite | null>(null),
    [ready, setReady] = useState(false);
  const owner = session?.userId;
  useEffect(() => {
    let active = true;
    setReady(false);
    setPending(null);
    if (owner)
      store
        .read(owner, kind)
        .then((value) => {
          if (active) {
            setPending(value);
            setReady(true);
          }
        })
        .catch((error) => {
          if (active) report(error);
        });
    return () => {
      active = false;
    };
  }, [owner, kind]);
  const submit = async <T>(
    path: string,
    body: Record<string, unknown>,
    context?: { patientId: string; patientName: string },
  ): Promise<T> => {
    if (!owner || !ready) throw new Error('Wait for the saved draft to load.');
    const epoch = api.epoch();
    const id = Crypto.randomUUID();
    const command = await store.save(owner, kind, {
      id,
      path,
      body: { ...body, eventId: id },
      context,
    });
    if (api.epoch() !== epoch) throw new ApiError(401, 'Account changed');
    setPending(command);
    try {
      const response = await api.request<T>(command.path, 'POST', command.body);
      await store.clear(owner, kind);
      if (api.epoch() === epoch) setPending(null);
      return response;
    } catch (error) {
      // A rejected validation/authorization request did not commit. Ambiguous errors retain identity.
      if (error instanceof ApiError && [400, 403, 404, 409, 422].includes(error.status)) {
        await store.clear(owner, kind);
        if (api.epoch() === epoch) setPending(null);
      }
      throw error;
    }
  };
  return { pending, ready, submit };
}
