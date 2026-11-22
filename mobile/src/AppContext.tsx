import React, { createContext, useContext, useEffect, useState, useRef } from 'react';
import Constants from 'expo-constants';
import { Alert, AppState, Platform } from 'react-native';
import { TreatmentValidationError } from './core/treatment';
import { ProfileValidationError } from './core/profile';
import { ApiClient, ApiError, UserFacingError } from './core/client';
import { OfflineCare } from './core/offlineCare';
import { OfflineQueue } from './core/offlineQueue';
import { AlarmConfirmationSync } from './core/alarmConfirmations';
import type { Session, User } from './core/types';
import { ReminderError } from './core/reminders';
import { ReminderSync } from './core/reminderSync';
import { enablePush, enableCareNotifications, pushBuildConfigured } from './platform/push';
import {
  clearReminders,
  medicationAlarmStatus,
  enableReminders,
  configureReminderPresentation,
  bindReminderAccount,
  alarmConfirmationStore,
  cancelDoseReminder,
} from './platform/reminders';
import { privateStorage } from './platform/storage';
import { translate, type MessageKey } from './i18n';

type Context = {
  api: ApiClient;
  queue: OfflineQueue;
  offlineCare: OfflineCare;
  offlineSavedAt: string | null;
  syncOfflineCare: () => Promise<void>;
  session: Session | null;
  user: User | null;
  ready: boolean;
  language: 'en' | 'ar';
  setLanguage: (value: 'en' | 'ar') => Promise<void>;
  t: (key: MessageKey) => string;
  reloadUser: () => Promise<void>;
  refreshReminders: () => Promise<void>;
  setReminders: (enabled: boolean) => Promise<boolean>;
  reminderStatus: 'off' | 'local' | 'remote' | 'denied' | null;
  reminderProblem: MessageKey | null;
  syncConfirmations: () => Promise<void>;
  confirmationRevision: number;
  report: (error: unknown) => void;
};
const AppContext = createContext<Context | null>(null);
export function AppProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null),
    [user, setUser] = useState<User | null>(null),
    [ready, setReady] = useState(false),
    [language, languageState] = useState<'en' | 'ar'>('en');
  const [reminderStatus, setReminderStatus] = useState<
    'off' | 'local' | 'remote' | 'denied' | null
  >(null);
  const [reminderProblem, setReminderProblem] = useState<MessageKey | null>(null);
  const [confirmationRevision, setConfirmationRevision] = useState(0);
  const [offlineCare] = useState(() => new OfflineCare(privateStorage));
  const [offlineSavedAt, setOfflineSavedAt] = useState<string | null>(null);
  const previousOwner = useRef<string | null>(null);
  const [api] = useState(() => {
    const url =
      Constants.expoConfig?.extra?.apiOrigin ??
      process.env.EXPO_PUBLIC_API_URL ??
      'http://10.0.2.2:8080';
    const localPreview = Constants.expoConfig?.extra?.buildChannel === 'local-preview';
    if (!__DEV__ && !localPreview && !url.startsWith('https://'))
      throw new Error('A production HTTPS API origin is required');
    return new ApiClient({
      baseURL: url,
      storage: privateStorage,
      changed: (value) => {
        if (previousOwner.current && previousOwner.current !== value?.userId)
          offlineCare.clear(previousOwner.current).catch(() => {});
        previousOwner.current = value?.userId || null;
        setSession(value);
        if (!value) clearReminders().catch(() => {});
        else
          bindReminderAccount(value.userId, () => api.current()?.userId === value.userId).catch(
            () => {},
          );
      },
    });
  });
  const [queue] = useState(() => new OfflineQueue(privateStorage));
  const [confirmationSync] = useState(
    () => new AlarmConfirmationSync(api, queue, alarmConfirmationStore, cancelDoseReminder),
  );
  const syncConfirmations = async () => {
    const epoch = api.epoch();
    const changed = await confirmationSync.sync();
    if (changed && api.epoch() === epoch) setConfirmationRevision((value) => value + 1);
  };
  const [reminderSync] = useState(
    () =>
      new ReminderSync(api, privateStorage, {
        platform: Platform.OS === 'android' ? 'android' : Platform.OS === 'ios' ? 'ios' : 'other',
        configure: enableReminders,
        clear: clearReminders,
        remoteConfigured: pushBuildConfigured,
        enableRemote: (ask) => enablePush(api, ask),
      }),
  );
  const t = (key: MessageKey) => translate(language, key);
  const report = (error: unknown) =>
    Alert.alert(
      t('error'),
      error instanceof ReminderError
        ? t(error.code)
        : error instanceof UserFacingError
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
  const syncOfflineCare = async () => {
    const epoch = api.epoch();
    const saved = await offlineCare.sync(api);
    if (api.epoch() === epoch) setOfflineSavedAt(saved.savedAt);
  };
  const reloadUser = async () => {
    const current = api.current();
    const epoch = api.epoch();
    if (current) {
      const value = await api.request<User>('/users/' + current.userId).catch(async (error) => {
        if (error instanceof ApiError && error.status === 0) {
          const saved = await offlineCare.lookup<User>(current, '/users/' + current.userId);
          if (saved) return saved.data;
        }
        throw error;
      });
      if (api.epoch() === epoch && api.current()?.userId === current.userId) setUser(value);
    }
  };
  useEffect(() => {
    configureReminderPresentation(() => !!api.current());
  }, [api]);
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
            'Dawak · دواك',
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
    if (ready && !session && !api.current()) clearReminders().catch(() => {});
  }, [ready, session?.userId]);
  useEffect(() => {
    setUser(null);
    if (session) {
      const epoch = api.epoch();
      offlineCare.lookup<User>(session, '/users/' + session.userId).then((saved) => {
        if (saved && api.epoch() === epoch) {
          setUser((current) => current ?? saved.data);
          setOfflineSavedAt(saved.savedAt);
        }
      });
      reloadUser().catch(() => {});
    }
  }, [session?.userId, session?.accessToken]);
  useEffect(() => {
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'active' && api.current()) reloadUser().catch(() => {});
    });
    return () => listener.remove();
  }, [api]);
  const syncReminders = async (ask = false) => {
    const epoch = api.epoch();
    try {
      const mode = await reminderSync.sync(t('brand'), t('reminderBody'), ask);
      if (api.epoch() !== epoch || mode === 'stale') return;
      setReminderStatus(mode);
      setReminderProblem(mode === 'denied' ? 'permissionDenied' : null);
      return mode;
    } catch (error) {
      if (api.epoch() !== epoch) return;
      setReminderProblem(error instanceof ReminderError ? error.code : 'remindersRefreshFailed');
      if (error instanceof ReminderError && error.code === 'remindersRequirePush')
        setReminderStatus('off');
      if (
        error instanceof ApiError &&
        error.status === 0 &&
        Platform.OS === 'android' &&
        (await privateStorage.get('reminders-' + api.current()?.userId)) === 'true'
      ) {
        const nativeStatus = await medicationAlarmStatus();
        if (api.epoch() !== epoch) return;
        setReminderStatus(nativeStatus?.enabled && nativeStatus.exact ? 'local' : 'denied');
        setReminderProblem(
          nativeStatus?.enabled && nativeStatus.exact
            ? null
            : nativeStatus && !nativeStatus.exact
              ? 'remindersExactAccess'
              : 'permissionDenied',
        );
      }
      if (ask) throw error;
    }
  };
  const refreshReminders = async () => {
    await syncReminders();
    if (api.current()?.role === 'patient') syncOfflineCare().catch(() => {});
  };
  const setReminders = async (enabled: boolean) => {
    if (enabled) {
      const mode = await syncReminders(true);
      if (mode === 'local' || mode === 'remote')
        enableCareNotifications(api, false).catch(() => {});
      return mode === 'local' || mode === 'remote';
    } else {
      const epoch = api.epoch();
      await reminderSync.disable();
      if (api.epoch() === epoch) {
        setReminderStatus('off');
        setReminderProblem(null);
      }
      return api.epoch() === epoch;
    }
  };
  useEffect(() => {
    setReminderStatus(null);
    setReminderProblem(null);
  }, [session?.userId]);
  useEffect(() => {
    if (!ready || !session || !user?.emailVerified) return;
    const rearm = async () => {
      if (session.role === 'patient') {
        await refreshReminders();
        await enableCareNotifications(api, false);
        return;
      }
      if (
        pushBuildConfigured() &&
        ((await privateStorage.get('push-' + session.userId)) === 'true' ||
          (await privateStorage.get('care-push-' + session.userId)) === 'true')
      ) {
        const capability = await api.request<{ enabled: boolean }>(
          '/api/push-devices/capabilities',
        );
        if (capability.enabled)
          await enablePush(
            api,
            false,
            (await privateStorage.get('push-' + session.userId)) === 'true',
          );
      }
    };
    rearm().catch(() => {});
    const subscription = AppState.addEventListener('change', (value) => {
      if (value === 'active') rearm().catch(() => {});
    });
    return () => subscription.remove();
  }, [ready, session?.userId, user?.emailVerified, language]);
  useEffect(() => {
    if (!ready || session?.role !== 'patient' || !(user?.emailVerified ?? session.emailVerified))
      return;
    const sync = () => {
      if (AppState.currentState === 'active') syncConfirmations().catch(() => {});
    };
    sync();
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'active') sync();
    });
    const timer = setInterval(sync, 15000);
    return () => {
      listener.remove();
      clearInterval(timer);
    };
  }, [ready, session?.userId, user?.emailVerified]);
  useEffect(() => {
    setOfflineSavedAt(null);
    if (!ready || session?.role !== 'patient') return;
    let active = true;
    offlineCare.load(session.userId).then((saved) => {
      if (active && saved) setOfflineSavedAt(saved.savedAt);
    });
    const sync = () => {
      if (AppState.currentState === 'active') syncOfflineCare().catch(() => {});
    };
    sync();
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'active') sync();
    });
    const timer = setInterval(sync, 60000);
    return () => {
      active = false;
      listener.remove();
      clearInterval(timer);
    };
  }, [ready, session?.userId, session?.reauthenticationRequired]);
  const setLanguage = async (value: 'en' | 'ar') => {
    await privateStorage.set('language', value);
    languageState(value);
  };
  return (
    <AppContext.Provider
      value={{
        api,
        queue,
        offlineCare,
        offlineSavedAt,
        syncOfflineCare,
        session,
        user,
        ready,
        language,
        setLanguage,
        t,
        reloadUser,
        report,
        refreshReminders,
        setReminders,
        reminderStatus,
        reminderProblem,
        syncConfirmations,
        confirmationRevision,
      }}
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
