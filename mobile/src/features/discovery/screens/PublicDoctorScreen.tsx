import { DetailRow } from '../../../components/RecordDetails';
import { specialtyLabel } from '../../../reference/catalog';
import React from 'react';
import { useApp } from '../../../AppContext';
import { Busy, Copy, Empty, Notice, Page, useWords } from '../../../components/ui';
import { useResource } from '../../../components/useResource';
import type { RouteParams } from '../../../core/navigation';
import type { PublicDoctor, Practice } from '../types';
import { ClinicCard } from '../components/ClinicCard';
import { ClinicMap } from '../components/ClinicMap';
import { ApiError } from '../../../core/client';
export function PublicDoctorScreen({ doctorId, clinicId, preview = false }: RouteParams) {
  const { t, language } = useApp(),
    w = useWords();
  const doctor = useResource<PublicDoctor>(
    doctorId && !preview ? '/api/doctor-directory/' + doctorId + '?catalogVersion=2' : null,
  );
  const practice = useResource<Practice>(preview ? '/api/my-practice' : null);
  const resource = preview ? practice : doctor;
  const data: PublicDoctor | null = preview
    ? practice.data
      ? {
          id: doctorId ?? '',
          name: practice.data.name,
          specialty: practice.data.specialty,
          bio: practice.data.bio ?? undefined,
          clinics: practice.data.clinics.filter((c) => c.published),
        }
      : null
    : doctor.data;
  const clinics = [...(data?.clinics ?? [])].sort(
    (a, b) => Number(b.id === clinicId) - Number(a.id === clinicId),
  );
  return (
    <Page>
      {resource.loading && <Busy />}
      {!!resource.error && (
        <Empty
          title={
            resource.error instanceof ApiError && resource.error.status === 404
              ? w('This doctor is no longer listed', 'الطبيب غير متاح في الدليل حاليًا')
              : t('connection')
          }
          action={t('tryAgain')}
          onPress={resource.reload}
        />
      )}
      {data && (
        <>
          {preview && (
            <Notice>
              {practice.data?.visible
                ? w(
                    'Private preview · published clinics can appear in search.',
                    'معاينة خاصة · العيادات المنشورة يمكن العثور عليها في البحث.',
                  )
                : w(
                    'Private preview · your public profile is hidden from search.',
                    'معاينة خاصة · ملفك العام مخفي من البحث.',
                  )}
            </Notice>
          )}
          <DetailRow label={w('Doctor', 'الطبيب')} value={data.name} />
          <DetailRow
            label={w('Specialty', 'التخصص')}
            value={specialtyLabel(data.specialty, language) || w('Not provided', 'غير متاح')}
          />
          {!!data.bio && <Copy>{data.bio}</Copy>}
          <Notice>
            {w(
              'Contact the clinic to confirm its details and availability before visiting.',
              'تواصل مع العيادة لتأكيد البيانات والمواعيد قبل الزيارة.',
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
          {!clinics.length && (
            <Empty title={w('No published clinics yet', 'لا توجد عيادات منشورة بعد')} />
          )}
          {clinics.map((clinic) => (
            <ClinicCard key={clinic.id} clinic={clinic} selected={clinic.id === clinicId} />
          ))}
        </>
      )}
    </Page>
  );
}
