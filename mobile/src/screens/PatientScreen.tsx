import React from 'react';
import { View } from 'react-native';
import { useApp } from '../AppContext';
import { usePage } from '../components/usePage';
import { useResource } from '../components/useResource';
import {
  Button,
  Busy,
  Card,
  Copy,
  Empty,
  MenuRow,
  Notice,
  Page,
  Row,
  palette,
  useWords,
} from '../components/ui';
import { Paging } from '../components/Paging';
import { displayTime } from '../core/time';
import { addDays, localDate } from '../core/dates';
import { currentMedicines } from '../core/product';
import type { Navigate, RouteParams } from '../core/navigation';
import { PersonHeader } from '../components/PersonHeader';
import { useDoseSummary } from '../components/useDoseSummary';
import { ApiError } from '../core/client';
import type { PatientProfile, Treatment } from '../core/types';
export function PatientScreen({
  patientId,
  patientName,
  navigate,
}: RouteParams & { navigate: Navigate }) {
  const { session, t, language } = useApp(),
    w = useWords();
  const profile = useResource<PatientProfile>(patientId ? '/patients/by-user/' + patientId : null);
  const treatments = usePage<Treatment>(
    patientId ? '/api/treatments?patientId=' + patientId + '&status=active' : null,
    10,
  );
  const today = localDate(new Date(), profile.data?.timezone || 'Africa/Cairo');
  const medicines = currentMedicines(treatments.data || [], today);
  const context = { patientId, patientName };
  const ready =
    !!profile.data || (profile.error instanceof ApiError && profile.error.status === 404);
  const summary = useDoseSummary(
    ready ? (patientId ?? null) : null,
    addDays(today, -7),
    addDays(today, -1),
  );
  return (
    <View style={{ flex: 1 }}>
      <Page>
        <PersonHeader
          name={patientName || w('Patient record', 'ملف المريض')}
          subtitle={
            w('Shared medical record', 'السجل الطبي المشارك') +
            ' · ' +
            (profile.data?.timezone || 'Africa/Cairo')
          }
        />
        <Card style={{ backgroundColor: palette.soft, borderWidth: 0 }}>
          <Copy bold>
            {w('Dose recordings · last 7 completed days', 'تسجيل الجرعات · آخر ٧ أيام مكتملة')}
          </Copy>
          {summary.loading && <Busy />}
          {!!summary.error && <Button secondary title={t('tryAgain')} onPress={summary.reload} />}
          {summary.data && (
            <>
              <Copy bold style={{ fontSize: 22 }}>
                {summary.data.evaluated
                  ? w(
                      `${summary.data.taken + summary.data.late} of ${summary.data.evaluated} doses recorded as taken`,
                      `${summary.data.taken + summary.data.late} من ${summary.data.evaluated} جرعة مسجّلة كمتناولة`,
                    )
                  : w('No tracked doses in this period', 'لا توجد جرعات متابَعة في الفترة دي')}
              </Copy>
              <Copy muted>
                {w('Unconfirmed', 'بدون تأكيد')}: {summary.data.missed} ·{' '}
                {w('Recorded not taken', 'مسجّلة لم تُؤخذ')}: {summary.data.skipped}
              </Copy>
            </>
          )}
          <Button
            secondary
            icon="clock"
            title={w('Dose report', 'تقرير الجرعات')}
            onPress={() => navigate('history', context)}
          />
          <Copy muted>
            {w(
              'Patient recordings, not proof of ingestion.',
              'تسجيلات المريض، وليست إثباتًا لتناول الدواء.',
            )}
          </Copy>
        </Card>
        <Copy bold style={{ fontSize: 22 }}>
          {w('Current medicines', 'الأدوية الحالية')}
        </Copy>
        {treatments.loading && <Busy />}
        {!!treatments.error && (
          <Empty title={t('connection')} action={t('tryAgain')} onPress={treatments.reload} />
        )}
        {treatments.data && medicines.length === 0 && (
          <Empty title={w('No current treatment recorded', 'لا يوجد علاج حالي مسجّل')} />
        )}
        <View style={{ borderRadius: 18, overflow: 'hidden' }}>
          {medicines.map(({ rx, drug }) => (
            <MenuRow
              key={drug.id}
              icon="pill"
              title={drug.drugName}
              detail={
                drug.dosage +
                ' · ' +
                drug.schedules
                  .map((slot) =>
                    slot.frequency === 'as_needed'
                      ? t('as_needed')
                      : displayTime(slot.time, language),
                  )
                  .join(' · ')
              }
              onPress={() =>
                navigate('medicine', { ...context, prescriptionId: rx.id, medicationId: drug.id })
              }
            />
          ))}
        </View>
        <Paging page={treatments} />
        <View style={{ borderRadius: 18, overflow: 'hidden' }}>
          <MenuRow
            icon="file"
            title={w('Treatment record', 'السجل العلاجي')}
            detail={w(
              'Prescriptions, authors and original instructions',
              'الروشتات وأطباؤها وتعليماتها الأصلية',
            )}
            onPress={() => navigate('record', context)}
          />
          <MenuRow
            icon="person"
            title={w('Health information', 'البيانات الصحية')}
            detail={w(
              'Patient-entered medical history and emergency contact',
              'التاريخ المرضي وبيانات الطوارئ المسجّلة',
            )}
            onPress={() => navigate('profile', context)}
          />
        </View>
        {session?.role === 'caregiver' && (
          <Notice>
            {w(
              'Shared records are read-only. Only the patient can confirm a dose.',
              'السجل المشترك للقراءة فقط. المريض وحده يقدر يؤكد تناول الجرعة.',
            )}
          </Notice>
        )}
      </Page>
      {session?.role === 'doctor' && (
        <View
          style={{
            padding: 16,
            borderTopWidth: 1,
            borderColor: palette.line,
            backgroundColor: palette.white,
          }}
        >
          <Button
            icon="plus"
            title={w('Write a prescription', 'كتابة روشتة')}
            onPress={() => navigate('compose', context)}
          />
        </View>
      )}
    </View>
  );
}
