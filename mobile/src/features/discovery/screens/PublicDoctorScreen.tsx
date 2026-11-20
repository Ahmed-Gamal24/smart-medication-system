import React from 'react';
import { useApp } from '../../../AppContext';
import { Busy, Copy, Empty, Notice, Page, useWords } from '../../../components/ui';
import { useResource } from '../../../components/useResource';
import type { RouteParams } from '../../../core/navigation';
import type { PublicDoctor } from '../types';
import { ClinicCard } from '../components/ClinicCard';
import { ClinicMap } from '../components/ClinicMap';
import { ApiError } from '../../../core/client';
export function PublicDoctorScreen({ doctorId, clinicId }: RouteParams) {
  const { t } = useApp(),
    w = useWords();
  const doctor = useResource<PublicDoctor>(doctorId ? '/api/doctor-directory/' + doctorId : null);
  const clinics = [...(doctor.data?.clinics ?? [])].sort(
    (a, b) => Number(b.id === clinicId) - Number(a.id === clinicId),
  );
  return (
    <Page>
      {doctor.loading && <Busy />}
      {!!doctor.error && (
        <Empty
          title={
            doctor.error instanceof ApiError && doctor.error.status === 404
              ? w('This doctor is no longer listed', 'الطبيب غير متاح في الدليل حاليًا')
              : t('connection')
          }
          action={t('tryAgain')}
          onPress={doctor.reload}
        />
      )}
      {doctor.data && (
        <>
          <Copy heading>{doctor.data.name}</Copy>
          <Copy bold>{doctor.data.specialty}</Copy>
          {!!doctor.data.bio && <Copy>{doctor.data.bio}</Copy>}
          <Notice>
            {w(
              'Professional account approved by the platform. Contact the clinic to confirm availability.',
              'حساب مهني معتمد من المنصة. تواصل مع العيادة لتأكيد المواعيد.',
            )}
          </Notice>
          <Copy heading>{w('Clinics', 'العيادات')}</Copy>
          {clinics.length > 0 && (
            <ClinicMap
              pins={clinics.map((c) => ({
                id: c.id,
                latitude: c.latitude,
                longitude: c.longitude,
                label: c.name,
              }))}
              selected={clinicId}
            />
          )}
          {clinics.map((clinic) => (
            <ClinicCard key={clinic.id} clinic={clinic} selected={clinic.id === clinicId} />
          ))}
        </>
      )}
    </Page>
  );
}
