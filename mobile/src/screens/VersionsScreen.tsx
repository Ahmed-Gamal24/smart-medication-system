import React, { useState } from 'react';
import { useApp } from '../AppContext';
import { Button, Busy, Card, Copy, Empty, Notice, Page, useWords } from '../components/ui';
import { usePage } from '../components/usePage';
import { Paging } from '../components/Paging';
import { displayDate } from '../core/dates';
import type { RouteParams } from '../core/navigation';
import type { Treatment } from '../core/types';
type Version = {
  revision: number;
  recordedAt: string;
  actorId: string | null;
  baseline: boolean;
  snapshot: Treatment & { timezone: string };
};
export function VersionsScreen({ prescriptionId }: RouteParams) {
  const { t, language } = useApp(),
    w = useWords(),
    [selected, setSelected] = useState<number | null>(null);
  const versions = usePage<Version>(
    prescriptionId ? '/api/treatments/' + prescriptionId + '/versions' : null,
    10,
  );
  const version = versions.data?.find((item) => item.revision === selected);
  return (
    <Page>
      <Copy heading>{w('Preserved versions', 'الإصدارات المحفوظة')}</Copy>
      <Notice>
        {w(
          'Versions start when record history was enabled. Earlier changes cannot be reconstructed. Personal-plan revisions also link to the previous plan.',
          'الإصدارات بتبدأ من تفعيل حفظ التاريخ؛ التغييرات الأقدم ما ينفعش نعيد تكوينها. تعديلات التذكير الشخصي كمان بتربط بالخطة السابقة.',
        )}
      </Notice>
      {versions.loading && <Busy />}
      {!!versions.error && (
        <Empty title={t('connection')} action={t('tryAgain')} onPress={versions.reload} />
      )}
      {versions.data?.length === 0 && (
        <Copy muted>
          {w('No preserved versions are available.', 'لا توجد إصدارات محفوظة متاحة.')}
        </Copy>
      )}
      {versions.data?.map((item) => (
        <Button
          key={item.revision}
          secondary={selected !== item.revision}
          title={
            w('Version', 'الإصدار') +
            ' ' +
            item.revision +
            ' · ' +
            new Date(item.recordedAt).toLocaleString(language) +
            (item.baseline ? ' · ' + w('Migration baseline', 'حالة بداية حفظ التاريخ') : '')
          }
          onPress={() => setSelected(item.revision)}
        />
      ))}
      <Paging page={versions} />
      {version && (
        <>
          <Card>
            <Copy bold>{w('Read-only preserved snapshot', 'نسخة محفوظة للقراءة فقط')}</Copy>
            <Copy>
              {version.snapshot.source === 'personal'
                ? w('Patient-owned reminder', 'تذكير أضافه المريض')
                : version.snapshot.doctorName}
            </Copy>
            <Copy>{version.snapshot.diagnosis || t('notProvided')}</Copy>
            <Copy>
              {displayDate(version.snapshot.startDate, language)} —{' '}
              {version.snapshot.endDate
                ? displayDate(version.snapshot.endDate, language)
                : t('noEndDate')}
            </Copy>
            <Copy>{version.snapshot.timezone}</Copy>
            {version.snapshot.notes && <Copy>{version.snapshot.notes}</Copy>}
          </Card>
          {version.snapshot.medications.map((drug) => (
            <Card key={drug.id}>
              <Copy bold>
                {drug.drugName} · {drug.dosage}
              </Copy>
              {drug.instructions && <Copy>{drug.instructions}</Copy>}
              <Copy muted>{drug.active ? t('active') : t('inactive')}</Copy>
              {drug.schedules.map((slot) => (
                <Copy key={slot.id}>
                  {t(slot.frequency)}
                  {slot.frequency !== 'as_needed' ? ' · ' + slot.time.slice(0, 5) : ''}
                  {slot.days.length ? ' · ' + slot.days.join(', ') : ''}
                </Copy>
              ))}
            </Card>
          ))}
        </>
      )}
    </Page>
  );
}
