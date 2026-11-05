import React from 'react';
import { useApp } from '../AppContext';
import { PatientProfileEditor } from '../components/PatientProfileEditor';
import { useResource } from '../components/useResource';
import { Button, Busy, Card, Copy, Page, useWords } from '../components/ui';
import { ApiError } from '../core/client';
import { displayDate } from '../core/dates';
import type { PatientProfile } from '../core/types';
export function ProfileScreen({ patientId }: { patientId?: string }) {
  const { session, language, t } = useApp(),
    w = useWords();
  const target = patientId || session?.userId;
  const profile = useResource<PatientProfile>(target ? '/patients/by-user/' + target : null);
  const ready =
    !!profile.data || (profile.error instanceof ApiError && profile.error.status === 404);
  const own = target === session?.userId && session?.role === 'patient';
  return (
    <Page>
      <Copy heading>{w('Health information', 'البيانات الصحية')}</Copy>
      {own ? (
        <PatientProfileEditor
          profile={profile.data}
          loading={profile.loading}
          ready={ready}
          reload={profile.reload}
        />
      ) : (
        <>
          {profile.loading && <Busy />}
          {!!profile.error && !ready && <Button title={t('tryAgain')} onPress={profile.reload} />}
          {ready && (
            <Card>
              {(
                [
                  'dateOfBirth',
                  'gender',
                  'bloodType',
                  'medicalHistory',
                  'emergencyContactName',
                  'emergencyContactPhone',
                  'timezone',
                ] as const
              ).map((key) => (
                <React.Fragment key={key}>
                  <Copy muted>{t(key)}</Copy>
                  <Copy>
                    {profile.data?.[key]
                      ? key === 'dateOfBirth'
                        ? displayDate(profile.data[key]!, language)
                        : key === 'gender'
                          ? t(profile.data[key]!)
                          : profile.data[key]
                      : t('notProvided')}
                  </Copy>
                </React.Fragment>
              ))}
            </Card>
          )}
        </>
      )}
      <Copy muted>
        {w(
          'Missing information is unknown. This is not a complete medical record or an emergency service.',
          'البيانات الناقصة غير معروفة. ده مش سجل طبي شامل ولا خدمة طوارئ.',
        )}
      </Copy>
    </Page>
  );
}
