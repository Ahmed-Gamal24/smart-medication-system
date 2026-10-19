import React, { createContext, useContext, useEffect, useState } from 'react';
import Constants from 'expo-constants';
import { Alert, AppState } from 'react-native';
import { TreatmentValidationError } from './core/treatment';
import { ProfileValidationError } from './core/profile';
import { ApiClient, ApiError, UserFacingError } from './core/client';
import { OfflineQueue } from './core/offlineQueue';
import type { Session, User, PatientProfile, Occurrence } from './core/types';
import { enablePush, pushBuildConfigured } from './platform/push';
import { clearReminders, enableReminders } from './platform/reminders';
import { addDays, localDate } from './core/dates';
import { privateStorage } from './platform/storage';
import { translate, type MessageKey } from './i18n';

type Context = {
  api: ApiClient;
  queue: OfflineQueue;
  session: Session | null;
  user: User | null;
  ready: boolean;
  language: 'en' | 'ar';
  setLanguage: (value: 'en' | 'ar') => Promise<void>;
  t: (key: MessageKey) => string;
  reloadUser: () => Promise<void>;
  report: (error: unknown) => void;
};
const AppContext = createContext<Context | null>(null);
export function AppProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null),
    [user, setUser] = useState<User | null>(null),
    [ready, setReady] = useState(false),
    [language, languageState] = useState<'en' | 'ar'>('en');
  const [api] = useState(() => {
    const url =
      Constants.expoConfig?.extra?.apiOrigin ??
      process.env.EXPO_PUBLIC_API_URL ??
      'http://10.0.2.2:8080';
    const localPreview = Constants.expoConfig?.extra?.buildChannel === 'local-preview';
    if (!__DEV__ && !localPreview && !url.startsWith('https://'))
      throw new Error('A production HTTPS API origin is required');
    return new ApiClient({ baseURL: url, storage: privateStorage, changed: setSession });
  });
  const [queue] = useState(() => new OfflineQueue(privateStorage));
  const t = (key: MessageKey) => translate(language, key);
  const report = (error: unknown) =>
    Alert.alert(
      t('error'),
      error instanceof UserFacingError
        ? error.message
        : error instanceof TreatmentValidationError || error instanceof ProfileValidationError
          ? t(error.code)
          : error instanceof ApiError && error.status === 0
            ? t('connection')
            : language === 'ar'
              ? t('tryAgain')
              : error instanceof Error
                ? error.message
                : t('tryAgain'),
    );
  const reloadUser = async () => {
    const current = api.current();
    const epoch = api.epoch();
    if (current) {
      const value = await api.request<User>('/users/' + current.userId);
      if (api.epoch() === epoch && api.current()?.userId === current.userId) setUser(value);
    }
  };
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const saved = await privateStorage.get('language');
        if (saved === 'ar' || saved === 'en') languageState(saved);
        await api.restore();
      } catch {
        if (active)
          Alert.alert(
            'Smart Medication',
            'Secure account storage is unavailable. Unlock your device and try again.',
          );
      } finally {
        if (active) setReady(true);
      }
    })();
    return () => {
      active = false;
    };
  }, [api]);
  useEffect(() => {
    if (ready && !session) clearReminders().catch(() => {});
  }, [ready, session?.userId]);
  useEffect(() => {
    setUser(null);
    if (session) reloadUser().catch(report);
  }, [session?.userId, session?.accessToken]);
  useEffect(() => {
    if (!ready || !session || !user?.emailVerified) return;
    const userId = session.userId;
    const rearm = async () => {
      if (pushBuildConfigured() && (await privateStorage.get('push-' + userId)) === 'true') {
        const capability = await api.request<{ enabled: boolean }>(
          '/api/push-devices/capabilities',
        );
        if (capability.enabled) await enablePush(api, false);
        return;
      }
      if (
        session.role !== 'patient' ||
        (await privateStorage.get('reminders-' + userId)) !== 'true'
      )
        return;
      const profile = await api
        .request<PatientProfile>('/patients/by-user/' + userId)
        .catch((error) => {
          if (error instanceof ApiError && error.status === 404) return null;
          throw error;
        });
      const today = localDate(new Date(), profile?.timezone ?? 'Africa/Cairo');
      const doses = await api.request<Occurrence[]>(
        `/api/dose-occurrences?patientId=${userId}&from=${today}&to=${addDays(today, 1)}`,
      );
      await enableReminders(
        doses,
        t('brand'),
        t('reminderBody'),
        false,
        () => api.current()?.userId === userId,
      );
    };
    rearm().catch(() => {});
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') rearm().catch(() => {});
    });
    return () => subscription.remove();
  }, [ready, session?.userId, user?.emailVerified, language]);
  const setLanguage = async (value: 'en' | 'ar') => {
    await privateStorage.set('language', value);
    languageState(value);
  };
  return (
    <AppContext.Provider
      value={{ api, queue, session, user, ready, language, setLanguage, t, reloadUser, report }}
    >
      {children}
    </AppContext.Provider>
  );
}
export function useApp() {
  const value = useContext(AppContext);
  if (!value) throw new Error('Missing application context');
  return value;
}
