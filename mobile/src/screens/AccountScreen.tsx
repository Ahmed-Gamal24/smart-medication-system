import React, { useEffect, useState } from 'react';
import { Alert, Linking, View } from 'react-native';
import { ApiError, UserFacingError } from '../core/client';
import { useApp } from '../AppContext';
import { Button, Card, Copy, Field, Page, styles, useAction } from '../components/ui';
import { useResource } from '../components/useResource';
import { addDays, localDate } from '../core/dates';
import { enablePush, pushBuildConfigured } from '../platform/push';
import { privateStorage } from '../platform/storage';
import { clearReminders, enableReminders } from '../platform/reminders';
import type { Occurrence, PatientProfile } from '../core/types';

type ActiveSession = { id: string; createdAt: string; expiresAt: string };
export function AccountScreen() {
  const { api, session, user, t, language, setLanguage, reloadUser } = useApp(),
    { busy, run } = useAction();
  const [password, setPassword] = useState(''),
    [nextPassword, setNextPassword] = useState(''),
    [repeat, setRepeat] = useState(''),
    [email, setEmail] = useState(''),
    [mode, setMode] = useState<'password' | 'email' | null>(null);
  const [timezone, setTimezone] = useState(
      () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'Africa/Cairo',
    ),
    [license, setLicense] = useState(''),
    [specialty, setSpecialty] = useState(''),
    [hospital, setHospital] = useState(''),
    [bio, setBio] = useState('');
  const application = useResource<{
    id: string;
    status: string;
    licenseNumber: string;
    specialty: string;
    hospitalName?: string;
    bio?: string;
    reviewReason?: string;
    revision: number;
  }>(
    session?.role === 'doctor_pending' || session?.role === 'doctor'
      ? '/api/doctor-applications/me'
      : null,
  );
  useEffect(() => {
    if (application.data) {
      setLicense(application.data.licenseNumber);
      setSpecialty(application.data.specialty);
      setHospital(application.data.hospitalName ?? '');
      setBio(application.data.bio ?? '');
    }
  }, [application.data?.id, application.data?.revision]);
  const push = useResource<{ enabled: boolean }>('/api/push-devices/capabilities');
  const sessions = useResource<ActiveSession[]>('/auth/sessions'),
    profiles = useResource<PatientProfile>(
      session?.role === 'patient' ? '/patients/by-user/' + session.userId : null,
    );
  const profile = profiles.data;
  const profileReady =
    !!profile || (profiles.error instanceof ApiError && profiles.error.status === 404);
  useEffect(() => {
    if (profile) setTimezone(profile.timezone);
  }, [profile?.timezone]);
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
  const saveProfile = () =>
    run(async () => {
      if (!profileReady) throw new UserFacingError(t('tryAgain'));
      const preserved = profile as (PatientProfile & Record<string, unknown>) | null;
      const body: Record<string, unknown> = { userId: session?.userId, timezone };
      for (const field of [
        'dateOfBirth',
        'gender',
        'bloodType',
        'medicalHistory',
        'emergencyContactName',
        'emergencyContactPhone',
      ])
        if (preserved?.[field] !== undefined) body[field] = preserved[field];
      await api.request(
        profile ? '/patients/' + profile.id : '/patients',
        profile ? 'PUT' : 'POST',
        body,
      );
      profiles.reload();
      Alert.alert(t('done'));
    });
  const reminders = () =>
    run(async () => {
      if (!session) return;
      const today = localDate(new Date(), profile?.timezone ?? 'Africa/Cairo');
      const doses = await api.request<Occurrence[]>(
        `/api/dose-occurrences?patientId=${session.userId}&from=${today}&to=${addDays(today, 1)}`,
      );
      const userId = session.userId;
      const allowed = await enableReminders(
        doses,
        t('brand'),
        t('reminderBody'),
        true,
        () => api.current()?.userId === userId,
      );
      if (allowed) {
        await privateStorage.set('reminders-' + userId, 'true');
        await privateStorage.remove('push-' + userId);
      }
      Alert.alert(t('reminders'), t(allowed ? 'remindersEnabled' : 'permissionDenied'));
    });
  const apply = () =>
    run(async () => {
      const epoch = api.epoch();
      await api.request('/api/doctor-applications', 'POST', {
        licenseNumber: license,
        specialty,
        hospitalName: hospital || null,
        bio: bio || null,
      });
      try {
        await clearReminders();
      } finally {
        await api.clear(epoch);
      }
      Alert.alert(t('done'), t('pendingDoctor'));
    });
  return (
    <Page>
      <Copy heading>{t('account')}</Copy>
      <Card>
        <Copy>{user?.fullName ?? t('brand')}</Copy>
        <Copy muted>{user?.email}</Copy>
        <Copy muted>{session ? t(session.role) : ''}</Copy>
        <Button secondary title={t('refresh')} onPress={() => run(reloadUser)} />
      </Card>
      {session?.role === 'patient' && (
        <Card>
          <Copy>{profile ? t('timezone') : t('setup')}</Copy>
          <Field label={t('timezone')} value={timezone} onChangeText={setTimezone} />
          <Button title={t('save')} onPress={saveProfile} disabled={busy || !profileReady} />
          {!profileReady && <Button secondary title={t('tryAgain')} onPress={profiles.reload} />}
          {!(push.data?.enabled && pushBuildConfigured()) && (
            <Button
              secondary
              title={t('enableReminders')}
              onPress={reminders}
              disabled={busy || !profileReady}
            />
          )}
        </Card>
      )}
      {push.data?.enabled && pushBuildConfigured() && (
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
      <Card>
        <Copy>{t('sessions')}</Copy>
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
      {application.data && (
        <Card>
          <Copy>{t('doctorApplication')}</Copy>
          <Copy>
            {application.data.status === 'approved'
              ? t('approved')
              : application.data.status === 'rejected'
                ? t('rejected')
                : application.data.status === 'revoked'
                  ? t('revoked')
                  : t('pendingDoctor')}
          </Copy>
          {application.data.reviewReason && <Copy muted>{application.data.reviewReason}</Copy>}
          <Button secondary title={t('refresh')} onPress={application.reload} />
        </Card>
      )}
      {(session?.role === 'patient' ||
        session?.role === 'caregiver' ||
        session?.role === 'doctor_pending') && (
        <Card>
          <Copy>{t('doctorApplication')}</Copy>
          <Copy muted>{t('doctorBody')}</Copy>
          <Field label={t('license')} value={license} onChangeText={setLicense} maxLength={255} />
          <Field
            label={t('specialty')}
            value={specialty}
            onChangeText={setSpecialty}
            maxLength={255}
          />
          <Field
            label={t('hospital')}
            value={hospital}
            onChangeText={setHospital}
            maxLength={255}
          />
          <Field
            label={t('professionalBio')}
            value={bio}
            onChangeText={setBio}
            multiline
            maxLength={10000}
          />
          <Button secondary title={t('submit')} onPress={apply} disabled={busy} />
        </Card>
      )}
      {process.env.EXPO_PUBLIC_PRIVACY_URL && (
        <Button
          secondary
          title={t('privacyPolicy')}
          onPress={() => run(() => Linking.openURL(process.env.EXPO_PUBLIC_PRIVACY_URL!))}
        />
      )}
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
      <Button
        secondary
        title={language === 'en' ? t('arabic') : t('english')}
        onPress={() => run(() => setLanguage(language === 'en' ? 'ar' : 'en'))}
      />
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
    </Page>
  );
}
