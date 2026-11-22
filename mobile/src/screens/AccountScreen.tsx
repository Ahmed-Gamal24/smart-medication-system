import { OfflineCareStatus } from '../components/OfflineCareStatus';
import Constants from 'expo-constants';
import React, { useEffect, useState } from 'react';
import { Alert, AppState, Linking, Platform, View } from 'react-native';
import { ApiError, UserFacingError } from '../core/client';
import { useApp } from '../AppContext';
import {
  Button,
  Card,
  Copy,
  Field,
  Page,
  styles,
  useAction,
  MenuRow,
  useWords,
} from '../components/ui';
import { useResource } from '../components/useResource';
import { enablePush, pushBuildConfigured } from '../platform/push';
import { privateStorage } from '../platform/storage';
import {
  clearReminders,
  medicationAlarmStatus,
  openMedicationAlarmSettings,
  testMedicationAlarm,
} from '../platform/reminders';
import type { Navigate } from '../core/navigation';
import type { PatientProfile } from '../core/types';

type ActiveSession = { id: string; createdAt: string; expiresAt: string };
export function AccountScreen({ navigate }: { navigate: Navigate }) {
  const w = useWords();
  const [section, setSection] = useState<'main' | 'reminders' | 'security' | 'sessions'>('main');
  const [alarm, setAlarm] = useState<Awaited<ReturnType<typeof medicationAlarmStatus>>>(null);
  const {
      api,
      session,
      user,
      t,
      language,
      setLanguage,
      reloadUser,
      setReminders,
      reminderStatus,
      reminderProblem,
    } = useApp(),
    { busy, run } = useAction();
  useEffect(() => {
    let active = true;
    const refresh = () => {
      if (section !== 'reminders' || session?.role !== 'patient') return;
      medicationAlarmStatus()
        .then((status) => {
          if (active) setAlarm(status);
        })
        .catch(() => {
          if (active) setAlarm(null);
        });
    };
    refresh();
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    return () => {
      active = false;
      listener.remove();
    };
  }, [section, session?.userId, reminderStatus]);
  const [password, setPassword] = useState(''),
    [nextPassword, setNextPassword] = useState(''),
    [repeat, setRepeat] = useState(''),
    [email, setEmail] = useState(''),
    [mode, setMode] = useState<'password' | 'email' | null>(null);
  const push = useResource<{ enabled: boolean }>('/api/push-devices/capabilities');
  const sessions = useResource<ActiveSession[]>('/auth/sessions'),
    profiles = useResource<PatientProfile>(
      session?.role === 'patient' ? '/patients/by-user/' + session.userId : null,
    );
  const profile = profiles.data;
  const profileReady =
    !!profile || (profiles.error instanceof ApiError && profiles.error.status === 404);
  const passwordChange = () =>
    run(async () => {
      if (nextPassword !== repeat) throw new UserFacingError(t('passwordsMismatch'));
      const epoch = api.epoch();
      await api.request('/users/' + session?.userId + '/password', 'PUT', {
        currentPassword: password,
        newPassword: nextPassword,
      });
      setPassword('');
      setNextPassword('');
      setRepeat('');
      try {
        await clearReminders();
      } finally {
        await api.clear(epoch);
      }
    });
  const emailChange = () =>
    run(async () => {
      await api.request('/auth/change-email', 'POST', {
        newEmail: email,
        currentPassword: password,
      });
      setPassword('');
      setEmail('');
      setMode(null);
      Alert.alert(t('done'), t('genericEmail'));
    });
  return (
    <Page>
      <Copy heading>{w('Settings', 'الإعدادات')}</Copy>
      {section !== 'main' && (
        <Button
          quiet
          title={w('Back to settings', 'العودة للإعدادات')}
          onPress={() => {
            setSection('main');
            setMode(null);
            setPassword('');
          }}
        />
      )}
      {section === 'main' && (
        <>
          <Card>
            <Copy>{user?.fullName ?? t('brand')}</Copy>
            <Copy muted>{user?.email}</Copy>
            <Copy muted>{session ? t(session.role) : ''}</Copy>
            <Button secondary title={t('refresh')} onPress={() => run(reloadUser)} />
          </Card>
          <MenuRow
            icon="bell"
            title={w('Reminders and alerts', 'التذكيرات والتنبيهات')}
            onPress={() => setSection('reminders')}
          />
          <MenuRow icon="shield" title={t('security')} onPress={() => setSection('security')} />
          <MenuRow icon="person" title={t('sessions')} onPress={() => setSection('sessions')} />
          {session?.role === 'patient' && (
            <MenuRow
              icon="box"
              title={w('Optional smart box', 'علبة الدواء الاختيارية')}
              onPress={() => navigate('box')}
            />
          )}
          <MenuRow
            icon="file"
            title={w('Professional account', 'الحساب المهني')}
            detail={w('Doctor application and review status', 'طلب حساب طبيب وحالة المراجعة')}
            onPress={() => navigate('professional')}
          />
          <Button
            secondary
            title={language === 'en' ? t('arabic') : t('english')}
            onPress={() => run(() => setLanguage(language === 'en' ? 'ar' : 'en'))}
          />
        </>
      )}
      {section === 'main' && <OfflineCareStatus />}
      {section === 'reminders' && session?.role === 'patient' && (
        <>
          <Card>
            <Copy>{t('reminders')}</Copy>
            <Copy muted>{t('remindersAutomatic')}</Copy>
            <Copy muted>
              {Platform.OS === 'android'
                ? w(
                    'Medication alarms ring repeatedly for up to 2 minutes, with Stop and a 5-minute Snooze. Alarm volume and Do Not Disturb follow your phone settings. Stopping an alarm does not record a dose.',
                    'منبّه الدواء بيرن بشكل متكرر لمدة تصل لدقيقتين، مع إيقاف وغفوة ٥ دقائق. مستوى صوت المنبّه وعدم الإزعاج حسب إعدادات هاتفك. إيقافه لا يسجّل تناول الجرعة.',
                  )
                : w(
                    'On iPhone this version uses notification reminders, not a ringing alarm screen.',
                    'على iPhone النسخة دي تستخدم إشعارات تذكير، وليست شاشة منبّه برنين متكرر.',
                  )}
            </Copy>
            {reminderStatus && (
              <Copy>
                {t(
                  reminderStatus === 'off'
                    ? 'remindersOff'
                    : reminderStatus === 'denied'
                      ? 'permissionDenied'
                      : reminderStatus === 'remote'
                        ? 'pushEnabled'
                        : 'remindersEnabled',
                )}
              </Copy>
            )}
            {reminderProblem && <Copy>{t(reminderProblem)}</Copy>}
            {Platform.OS === 'android' && alarm?.alarm && (
              <>
                <Copy muted>
                  {alarm.fullScreen
                    ? w('Lock-screen alarm access is allowed.', 'عرض المنبّه على شاشة القفل مسموح.')
                    : w(
                        'Allow full-screen alarms to show alarm controls when the phone is locked. Without this access, use the notification controls while the alarm rings.',
                        'اسمح بعرض المنبّه على شاشة القفل. بدون الإذن، تحكّم في الرنين من الإشعار.',
                      )}
                </Copy>
                <Button
                  secondary
                  title={w('Alarm display settings', 'إعدادات ظهور المنبّه')}
                  onPress={() => run(openMedicationAlarmSettings)}
                  disabled={busy}
                />
                <Button
                  secondary
                  title={w('Test alarm · 10 seconds', 'تجربة المنبّه · ١٠ ثوانٍ')}
                  onPress={() => run(testMedicationAlarm)}
                  disabled={busy || reminderStatus !== 'local'}
                />
              </>
            )}
            <Button
              secondary
              title={t('enableReminders')}
              onPress={() =>
                run(async () => {
                  await setReminders(true);
                })
              }
              disabled={busy || !profileReady || !(user?.emailVerified ?? session.emailVerified)}
            />
            {reminderStatus !== 'off' && (
              <Button
                secondary
                title={t('disableReminders')}
                onPress={() =>
                  run(async () => {
                    await setReminders(false);
                  })
                }
                disabled={busy}
              />
            )}
          </Card>
        </>
      )}
      {section === 'reminders' &&
        session?.role !== 'patient' &&
        push.data?.enabled &&
        pushBuildConfigured() && (
          <Button
            secondary
            title={t('enablePush')}
            disabled={busy}
            onPress={() =>
              run(async () => {
                const enabled = await enablePush(api);
                if (enabled && session) {
                  await privateStorage.set('push-' + session.userId, 'true');
                  await privateStorage.remove('reminders-' + session.userId);
                  await clearReminders();
                }
                Alert.alert(t('reminders'), t(enabled ? 'pushEnabled' : 'permissionDenied'));
              })
            }
          />
        )}
      {section === 'security' && (
        <Card>
          <Copy>{t('security')}</Copy>
          <View style={styles.row}>
            <Button
              secondary
              title={t('changePassword')}
              onPress={() => {
                setMode('password');
                setPassword('');
              }}
            />
            <Button
              secondary
              title={t('changeEmail')}
              onPress={() => {
                setMode('email');
                setPassword('');
              }}
            />
          </View>
          {mode && (
            <>
              <Field
                label={t('currentPassword')}
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                autoComplete="current-password"
                maxLength={72}
              />
              {mode === 'password' ? (
                <>
                  <Field
                    label={t('newPassword')}
                    value={nextPassword}
                    onChangeText={setNextPassword}
                    secureTextEntry
                    autoComplete="new-password"
                    maxLength={72}
                  />
                  <Field
                    label={t('repeatPassword')}
                    value={repeat}
                    onChangeText={setRepeat}
                    secureTextEntry
                    autoComplete="new-password"
                    maxLength={72}
                  />
                </>
              ) : (
                <Field
                  label={t('emailChange')}
                  value={email}
                  onChangeText={setEmail}
                  keyboardType="email-address"
                  autoComplete="email"
                  maxLength={255}
                />
              )}
              <Button
                title={t('save')}
                onPress={mode === 'password' ? passwordChange : emailChange}
                disabled={busy}
              />
            </>
          )}
        </Card>
      )}
      {section === 'sessions' && (
        <Card>
          <Copy>{t('sessions')}</Copy>
          {!!sessions.error && <Button title={t('tryAgain')} onPress={sessions.reload} />}
          {sessions.data?.map((item) => (
            <View key={item.id} style={{ gap: 8 }}>
              <Copy muted>{new Date(item.createdAt).toLocaleString(language)}</Copy>
              <Button
                secondary
                title={t('revokeSession')}
                disabled={busy}
                onPress={() =>
                  run(async () => {
                    await api.request('/auth/sessions/' + item.id, 'DELETE');
                    sessions.reload();
                  })
                }
              />
            </View>
          ))}
          <Button
            secondary
            title={t('logoutAll')}
            disabled={busy}
            onPress={() =>
              run(async () => {
                const epoch = api.epoch();
                await api.request('/auth/logout-all', 'POST');
                try {
                  await clearReminders();
                } finally {
                  await api.clear(epoch);
                }
              })
            }
          />
        </Card>
      )}
      {section === 'reminders' &&
        session?.role !== 'patient' &&
        (!push.data?.enabled || !pushBuildConfigured()) && (
          <Copy muted>
            {w(
              'Remote alerts are not configured for this installation.',
              'التنبيهات عن بُعد غير مُعدّة للنسخة دي. تخطيط السجل يظل متاحًا.',
            )}
          </Copy>
        )}
      {section === 'security' && process.env.EXPO_PUBLIC_PRIVACY_URL && (
        <Button
          secondary
          title={t('privacyPolicy')}
          onPress={() => run(() => Linking.openURL(process.env.EXPO_PUBLIC_PRIVACY_URL!))}
        />
      )}
      {section === 'security' && (
        <Button
          secondary
          title={t('deleteAccount')}
          onPress={() =>
            run(async () => {
              const origin =
                process.env.EXPO_PUBLIC_ACCOUNT_ORIGIN ??
                process.env.EXPO_PUBLIC_API_URL ??
                'http://10.0.2.2:8080';
              await Linking.openURL(
                origin.replace(/\/+$/, '') + '/account/delete-account.html#lang=' + language,
              );
            })
          }
        />
      )}
      {section === 'main' && (
        <Button
          title={t('signOut')}
          disabled={busy}
          onPress={() =>
            run(async () => {
              try {
                await clearReminders();
              } finally {
                await api.logout();
              }
            })
          }
        />
      )}
    </Page>
  );
}
