import React from 'react';
import { View, useWindowDimensions } from 'react-native';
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
import { displayDate, localDate } from '../core/dates';
import { currentMedicines, medicationEnd } from '../core/product';
import type { Navigate, RouteParams } from '../core/navigation';
import type { PatientProfile, Treatment } from '../core/types';
export function PatientScreen({
  patientId,
  patientName,
  navigate,
}: RouteParams & { navigate: Navigate }) {
  const { session, t, language } = useApp(),
    w = useWords();
  const { fontScale } = useWindowDimensions();
  const actionStyle =
    fontScale > 1.25 ? { width: '100%' as const } : { flexGrow: 1, flexBasis: 160 };
  const profile = useResource<PatientProfile>(patientId ? '/patients/by-user/' + patientId : null);
  const treatments = usePage<Treatment>(
    patientId ? '/api/treatments?patientId=' + patientId + '&status=active' : null,
    10,
  );
  const today = localDate(new Date(), profile.data?.timezone || 'Africa/Cairo');
  const medicines = currentMedicines(treatments.data || [], today);
  const context = { patientId, patientName };
  return (
    <View style={{ flex: 1 }}>
      <Page>
        <Copy heading>{w('Patient overview', 'ملف المريض')}</Copy>
        <Copy muted>
          {w('Sharing accepted', 'المشاركة مقبولة')} · {profile.data?.timezone || 'Africa/Cairo'}
        </Copy>
        <Row
          style={fontScale > 1.25 ? { flexDirection: 'column', alignItems: 'stretch' } : undefined}
        >
          <View style={actionStyle}>
            <Button
              secondary
              icon="file"
              title={w('Treatment record', 'السجل العلاجي')}
              onPress={() => navigate('record', context)}
            />
          </View>
          <View style={actionStyle}>
            <Button
              secondary
              icon="clock"
              title={w('Dose report', 'تقرير الجرعات')}
              onPress={() => navigate('history', context)}
            />
          </View>
        </Row>
        <Copy muted>
          {w('Allergy information is not recorded.', 'بيانات الحساسية غير مسجّلة.')}
        </Copy>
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
        {medicines.map(({ rx, drug }) => (
          <Card key={drug.id}>
            <Copy bold style={{ fontSize: 22 }}>
              {drug.drugName}
            </Copy>
            <Copy bold>{drug.dosage}</Copy>
            <Copy muted>
              {rx.source === 'personal'
                ? w(
                    'Added by patient · not an in-app prescription',
                    'أضافه المريض · ليست روشتة من طبيب داخل التطبيق',
                  )
                : rx.doctorName}
            </Copy>
            <Copy muted>
              {drug.schedules
                .map((slot) =>
                  slot.frequency === 'as_needed'
                    ? t('as_needed')
                    : displayTime(slot.time, language),
                )
                .join(' · ')}
            </Copy>
            {drug.instructions && <Copy>{drug.instructions}</Copy>}
            <Copy muted>
              {w('Planned end', 'النهاية المحددة')}:{' '}
              {medicationEnd(rx, drug)
                ? displayDate(medicationEnd(rx, drug)!, language)
                : t('noEndDate')}
            </Copy>
            <Button
              quiet
              title={w('View source and details', 'عرض المصدر والتفاصيل')}
              onPress={() =>
                navigate('medicine', { ...context, prescriptionId: rx.id, medicationId: drug.id })
              }
            />
          </Card>
        ))}
        <Paging page={treatments} />
        <Card>
          <Copy bold>{w('Recorded health information', 'البيانات الصحية المسجّلة')}</Copy>
          {profile.loading ? (
            <Busy />
          ) : (
            <>
              <Copy>
                {t('bloodType')}:{' '}
                {profile.data?.bloodType
                  ? '\u2068' + profile.data.bloodType + '\u2069'
                  : t('notProvided')}
              </Copy>
              <Copy muted>
                {profile.data?.medicalHistory ||
                  w('Medical history is not recorded.', 'التاريخ المرضي غير مسجّل.')}
              </Copy>
            </>
          )}
          <Copy muted>
            {w(
              'Allergy information is not recorded in this version.',
              'بيانات الحساسية غير مسجّلة في النسخة دي.',
            )}
          </Copy>
          <Button
            quiet
            title={w('View health information', 'عرض البيانات الصحية')}
            onPress={() => navigate('profile', context)}
          />
        </Card>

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
