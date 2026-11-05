import React, { useEffect, useState } from 'react';
import { Alert } from 'react-native';
import { useApp } from '../AppContext';
import { patientProfileBody, profileDraft } from '../core/profile';
import type { PatientProfile } from '../core/types';
import { CalendarField } from './CalendarField';
import { Button, Busy, Card, Choices, Copy, Field, useAction } from './ui';

export function PatientProfileEditor({
  profile,
  loading,
  ready,
  reload,
}: {
  profile: PatientProfile | null;
  loading: boolean;
  ready: boolean;
  reload: () => void;
}) {
  const { api, session, user, t, refreshReminders } = useApp();
  const verified = user?.emailVerified ?? session?.emailVerified ?? false;
  const { busy, run } = useAction();
  const [draft, setDraft] = useState(() => profileDraft(profile));
  useEffect(() => {
    if (profile) setDraft(profileDraft(profile));
  }, [profile]);
  const field = (key: keyof typeof draft, value: string) =>
    setDraft((current) => ({ ...current, [key]: value }));
  const save = () =>
    run(async () => {
      if (!session || !ready) return;
      const body = patientProfileBody(session.userId, draft);
      await api.request(
        profile ? '/patients/' + profile.id : '/patients',
        profile ? 'PUT' : 'POST',
        body,
      );
      reload();
      await refreshReminders();
      Alert.alert(t('done'), t('profileSaved'));
    });
  return (
    <Card>
      <Copy>{t('profileTitle')}</Copy>
      <Copy muted>{t('profileOptional')}</Copy>
      {!verified && <Copy muted>{t('verifyBody')}</Copy>}
      {loading && <Busy />}
      {!loading && !ready && <Button title={t('tryAgain')} onPress={reload} />}
      {ready && (
        <>
          <Field
            label={t('timezone')}
            value={draft.timezone}
            onChangeText={(value) => field('timezone', value)}
            maxLength={255}
            editable={!busy}
          />
          <Copy muted>{t('timezoneHelp')}</Copy>
          <Button
            secondary
            title={t('useDeviceTimezone')}
            disabled={busy}
            onPress={() =>
              field('timezone', Intl.DateTimeFormat().resolvedOptions().timeZone || 'Africa/Cairo')
            }
          />
          <CalendarField
            label={t('dateOfBirth')}
            value={draft.dateOfBirth}
            onChange={(value) => field('dateOfBirth', value)}
            disabled={busy}
          />
          <Copy>{t('gender')}</Copy>
          <Choices
            options={['', 'male', 'female'] as const}
            value={draft.gender}
            onChange={(value) => field('gender', value)}
            label={(value) => t(value || 'notProvided')}
            disabled={busy}
          />
          <Field
            label={t('bloodType')}
            value={draft.bloodType}
            onChangeText={(value) => field('bloodType', value)}
            maxLength={50}
            editable={!busy}
          />
          <Field
            label={t('medicalHistory')}
            value={draft.medicalHistory}
            onChangeText={(value) => field('medicalHistory', value)}
            multiline
            maxLength={10000}
            editable={!busy}
          />
          <Field
            label={t('emergencyContactName')}
            value={draft.emergencyContactName}
            onChangeText={(value) => field('emergencyContactName', value)}
            autoComplete="name"
            maxLength={255}
            editable={!busy}
          />
          <Field
            label={t('emergencyContactPhone')}
            value={draft.emergencyContactPhone}
            onChangeText={(value) => field('emergencyContactPhone', value)}
            keyboardType="phone-pad"
            maxLength={255}
            editable={!busy}
          />
          <Copy muted>{t('emergencyContactBody')}</Copy>
          <Button
            title={t(busy ? 'loading' : 'save')}
            onPress={save}
            disabled={busy || !verified}
          />
        </>
      )}
    </Card>
  );
}
