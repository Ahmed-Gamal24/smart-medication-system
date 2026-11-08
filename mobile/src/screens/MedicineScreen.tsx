import React from 'react';
import { Alert, View } from 'react-native';
import { useApp } from '../AppContext';
import {
  Button,
  Busy,
  Card,
  Copy,
  Empty,
  Notice,
  Page,
  StatusBadge,
  useAction,
  useWords,
} from '../components/ui';
import { PrescriptionActions } from '../components/PrescriptionActions';
import { useResource } from '../components/useResource';
import { displayDate } from '../core/dates';
import { displayTime } from '../core/time';
import { medicationEnd } from '../core/product';
import type { Navigate, RouteParams } from '../core/navigation';
import type { Treatment } from '../core/types';
export function MedicineScreen({
  navigate,
  prescriptionId,
  medicationId,
  patientId,
  patientName,
}: RouteParams & { navigate: Navigate }) {
  const { api, session, t, language, refreshReminders } = useApp(),
    w = useWords(),
    { busy, run } = useAction();
  const treatment = useResource<Treatment>(
    prescriptionId ? '/api/treatments/' + prescriptionId : null,
  );
  const rx = treatment.data;
  const days =
    language === 'ar'
      ? ['الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت', 'الأحد']
      : ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  const personal = rx?.source === 'personal';
  const owner = personal && rx.patientId === session?.userId && session?.role === 'patient';
  const archive = () =>
    Alert.alert(
      w('Archive this reminder?', 'أرشفة التذكير؟'),
      w(
        'Future reminders stop. Previous dose records remain in your history.',
        'التذكيرات القادمة هتتوقف، وسجل الجرعات السابقة هيفضل محفوظ.',
      ),
      [
        { text: t('cancel'), style: 'cancel' },
        {
          text: w('Archive', 'أرشفة'),
          style: 'destructive',
          onPress: () =>
            run(async () => {
              await api.request('/api/personal-plans/' + rx!.id + '/archive', 'POST');
              await refreshReminders();
              treatment.reload();
            }),
        },
      ],
    );
  return (
    <Page>
      {treatment.loading && <Busy />}
      {!!treatment.error && (
        <Empty title={t('connection')} action={t('tryAgain')} onPress={treatment.reload} />
      )}
      {rx && (
        <>
          <Copy heading>
            {medicationId
              ? w('Medicine details', 'تفاصيل الدواء')
              : w('Full treatment record', 'السجل العلاجي كاملًا')}
          </Copy>
          <View
            style={{
              flexDirection: language === 'ar' ? 'row-reverse' : 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <StatusBadge status={rx.status} />
            <PrescriptionActions treatment={rx} onChanged={treatment.reload} />
          </View>
          {session?.role === 'patient' && rx.patientId === session.userId && (
            <Notice>
              {rx.remindersEnabled
                ? w(
                    'This prescription is included in your reminders. Phone notification permissions are managed in Settings.',
                    'الروشتة ضمن تذكيراتك. صلاحيات تنبيهات الموبايل متاحة في الإعدادات.',
                  )
                : w(
                    'This prescription has no reminders. Open ⋮ to enable them or share a PDF.',
                    'الروشتة دي بدون تذكيرات. افتح ⋮ لتفعيلها أو مشاركة PDF.',
                  )}
            </Notice>
          )}
          <Card>
            {session?.role !== 'patient' && <Copy bold>{rx.patientName}</Copy>}
            <Copy bold>{personal ? w('Personal reminder', 'تذكير شخصي') : rx.doctorName}</Copy>
            {!personal && (
              <Copy muted>
                {rx.doctorSpecialty || w('Specialty not recorded', 'التخصص غير مسجّل')}
              </Copy>
            )}
            <Copy muted>
              {personal
                ? w(
                    'Entered by the patient. This is not a prescription issued in the app.',
                    'أدخله المريض. ليست روشتة صادرة من طبيب داخل التطبيق.',
                  )
                : w('Prescribing doctor', 'الطبيب صاحب الروشتة')}
            </Copy>
            {personal && rx.reportedPrescriber && (
              <Copy>
                {w('Reported doctor', 'الطبيب المذكور بواسطة المريض')}: {rx.reportedPrescriber}
              </Copy>
            )}
            {!medicationId && (
              <>
                <Copy muted>{t('diagnosis')}</Copy>
                <Copy>{rx.diagnosis || t('notProvided')}</Copy>
              </>
            )}
            <Copy muted>
              {w('Starts', 'البداية')}: {displayDate(rx.startDate, language)}
            </Copy>
            <Copy muted>
              {w('Planned end', 'النهاية المحددة')}:{' '}
              {rx.endDate ? displayDate(rx.endDate, language) : t('noEndDate')}
            </Copy>
            {rx.notes && <Copy>{rx.notes}</Copy>}
          </Card>
          {rx.medications
            .filter((drug) => !medicationId || drug.id === medicationId)
            .map((drug) => (
              <Card key={drug.id}>
                <Copy heading>{drug.drugName}</Copy>
                <Copy bold>{drug.dosage}</Copy>
                {!drug.active && <StatusBadge status="inactive" />}
                <Copy>
                  {drug.instructions ||
                    w('No additional instructions recorded.', 'لا توجد تعليمات إضافية مسجّلة.')}
                </Copy>
                {drug.schedules.map((slot) => (
                  <React.Fragment key={slot.id}>
                    <Copy bold>
                      {t(slot.frequency)}
                      {slot.frequency !== 'as_needed'
                        ? ' · ' + displayTime(slot.time, language)
                        : ''}
                    </Copy>
                    {slot.frequency === 'specific_days' && (
                      <Copy muted>{slot.days.map((day) => days[day - 1]).join(' · ')}</Copy>
                    )}
                    {slot.frequency === 'as_needed' && <Copy muted>{t('asNeededBody')}</Copy>}
                  </React.Fragment>
                ))}
                <Copy muted>
                  {w('Medicine ends', 'نهاية الدواء')}:{' '}
                  {medicationEnd(rx, drug)
                    ? displayDate(medicationEnd(rx, drug)!, language)
                    : t('noEndDate')}
                </Copy>
              </Card>
            ))}
          {medicationId && !rx.medications.some((drug) => drug.id === medicationId) && (
            <Empty
              title={w('Medicine not found in this record', 'الدواء غير موجود في هذا السجل')}
            />
          )}
          {medicationId && (
            <Button
              secondary
              title={w('View the full prescription', 'عرض الروشتة كاملة')}
              onPress={() =>
                navigate('prescription', { patientId, patientName, prescriptionId: rx.id })
              }
            />
          )}
          {owner && rx.status === 'active' && (
            <>
              {rx.medications.some((drug) => drug.assignable) && (
                <Button
                  title={w('Edit my reminder', 'تعديل تذكيري')}
                  onPress={() => navigate('personal', { prescriptionId: rx.id })}
                />
              )}

              <Button
                danger
                title={w('Archive reminder', 'أرشفة التذكير')}
                onPress={archive}
                disabled={busy}
              />
            </>
          )}
          {!medicationId && (
            <Button
              secondary
              icon="file"
              title={w('Preserved versions', 'الإصدارات المحفوظة')}
              onPress={() =>
                navigate('versions', { patientId, patientName, prescriptionId: rx.id })
              }
            />
          )}
          {rx.replacesId && (
            <Button
              secondary
              title={w('View previous personal plan', 'عرض الخطة الشخصية السابقة')}
              onPress={() =>
                navigate('prescription', { patientId, patientName, prescriptionId: rx.replacesId! })
              }
            />
          )}
          {!owner && (
            <Notice>
              {w(
                'This record is read-only. Follow the recorded instructions and speak with the prescribing doctor about changes.',
                'السجل ده للقراءة فقط. اتبع التعليمات المسجّلة وراجع الطبيب صاحب الروشتة لو محتاج تغيير.',
              )}
            </Notice>
          )}
        </>
      )}
    </Page>
  );
}
