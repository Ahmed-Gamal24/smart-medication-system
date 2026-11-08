import React, { useEffect, useRef, useState } from 'react';
import { Alert, type ScrollViewInstance } from 'react-native';
import * as Crypto from 'expo-crypto';
import { useApp } from '../AppContext';
import {
  Button,
  Busy,
  Card,
  Copy,
  Field,
  Notice,
  Page,
  Row,
  useAction,
  useWords,
} from '../components/ui';
import { CalendarField } from '../components/CalendarField';
import { MedicationEditor } from '../components/MedicationEditor';
import { usePendingWrite } from '../components/usePendingWrite';
import { usePage } from '../components/usePage';
import { useResource } from '../components/useResource';
import { Paging } from '../components/Paging';
import { localDate } from '../core/dates';
import { displayTime } from '../core/time';
import { treatmentBody, type DraftMedication } from '../core/treatment';
import { personalRevisionDates } from '../core/product';
import { ApiError, UserFacingError } from '../core/client';
import type { Navigate, RouteParams } from '../core/navigation';
import type { ClinicalRelation, PatientProfile, Treatment } from '../core/types';
const freshDrug = (): DraftMedication => ({
  key: Crypto.randomUUID(),
  drugName: '',
  dosage: '',
  instructions: '',
  totalDays: '',
  schedules: [{ time: '09:00', frequency: 'daily', days: [] }],
});
export function ComposerScreen({
  navigate,
  personal = false,
  patientId,
  patientName,
  prescriptionId,
}: RouteParams & { navigate: Navigate; personal?: boolean }) {
  const { api, session, t, language, refreshReminders } = useApp(),
    w = useWords(),
    { busy, run } = useAction();
  const [step, setStep] = useState(0),
    [patient, setPatient] = useState(patientId || ''),
    [name, setName] = useState(patientName || ''),
    [diagnosis, setDiagnosis] = useState(''),
    [prescriber, setPrescriber] = useState('');
  const [start, setStart] = useState(
      localDate(new Date(), Intl.DateTimeFormat().resolvedOptions().timeZone || 'Africa/Cairo'),
    ),
    [end, setEnd] = useState(''),
    [drugs, setDrugs] = useState<DraftMedication[]>(() => [freshDrug()]),
    [index, setIndex] = useState(0),
    [saved, setSaved] = useState<{ id: string; patientId: string; patientName: string } | null>(
      null,
    );
  const pageRef = useRef<ScrollViewInstance>(null);
  const initialized = useRef(false);
  const initialDate = useRef(false);
  const commands = usePendingWrite(personal ? 'personal' : 'prescription');
  const relations = usePage<ClinicalRelation>(
    !personal && !patientId ? '/api/doctor-patient-relations' : null,
  );
  const profile = useResource<PatientProfile>(
    personal
      ? '/patients/by-user/' + session?.userId
      : patient
        ? '/patients/by-user/' + patient
        : null,
  );
  const profileReady =
    !!profile.data || (profile.error instanceof ApiError && profile.error.status === 404);
  useEffect(() => {
    if (!initialDate.current && profileReady) {
      initialDate.current = true;
      if (!prescriptionId)
        setStart(localDate(new Date(), profile.data?.timezone || 'Africa/Cairo'));
    }
  }, [profile.data, profile.error]);
  useEffect(() => {
    if (!patientId && commands.pending?.context) {
      setPatient(commands.pending.context.patientId);
      setName(commands.pending.context.patientName);
    }
  }, [commands.pending?.id]);
  const original = useResource<Treatment>(
    personal && prescriptionId ? '/api/treatments/' + prescriptionId : null,
  );
  useEffect(() => {
    if (
      !initialized.current &&
      original.data &&
      profileReady &&
      original.data.source === 'personal' &&
      original.data.patientId === session?.userId
    ) {
      initialized.current = true;
      const rx = original.data;
      setPrescriber(rx.reportedPrescriber || '');
      const dates = personalRevisionDates(
        rx,
        localDate(new Date(), profile.data?.timezone || 'Africa/Cairo'),
      );
      setEnd(dates.end || '');
      setStart(dates.start);
      setDrugs(
        rx.medications.map((drug) => ({
          key: drug.id,
          drugName: drug.drugName,
          dosage: drug.dosage,
          instructions: drug.instructions || '',
          totalDays: dates.remainingDays?.toString() || '',
          schedules: drug.schedules.map((slot) => ({ ...slot, time: slot.time.slice(0, 5) })),
        })),
      );
    }
  }, [original.data, profileReady, profile.data?.timezone]);
  const choosePatient = (relation: ClinicalRelation) => {
    const select = () => {
      if (patient && patient !== relation.patientId) {
        setDrugs([freshDrug()]);
        setDiagnosis('');
        setEnd('');
        setIndex(0);
        initialDate.current = false;
      }
      setPatient(relation.patientId);
      setName(relation.patientName);
    };
    if (patient && patient !== relation.patientId)
      Alert.alert(
        w('Change the patient?', 'تغيير المريض؟'),
        w(
          'This clears the current prescription draft so medicines cannot carry over to another patient.',
          'ده هيمسح مسودة الروشتة الحالية عشان الأدوية ما تنتقلش لمريض تاني.',
        ),
        [
          { text: t('cancel'), style: 'cancel' },
          { text: w('Change patient', 'تغيير المريض'), onPress: select },
        ],
      );
    else select();
  };
  const target = personal ? session!.userId : patient;
  const update = (value: DraftMedication) =>
    setDrugs((items) => items.map((drug, i) => (i === index ? value : drug)));
  const validateDrug = () => treatmentBody(target || 'unselected', '', start, end, [drugs[index]]);
  const next = () =>
    run(async () => {
      if (step === 0) {
        if (!target) throw new UserFacingError(t('selectPatient'));
        treatmentBody(target, diagnosis, start, end, [freshDrugWithName()]);
      } else treatmentBody(target, diagnosis, start, end, drugs);
      setStep(step + 1);
    });
  function freshDrugWithName() {
    return { ...freshDrug(), drugName: 'validation', dosage: 'validation' };
  }
  const path = personal
    ? '/api/personal-plans' + (prescriptionId ? '/' + prescriptionId + '/revisions' : '')
    : '/api/treatments';
  const save = () =>
    run(async () => {
      const body =
        commands.pending?.body ||
        (() => {
          const body = treatmentBody(target, diagnosis, start, end, drugs);
          return personal
            ? {
                startDate: body.startDate,
                endDate: body.endDate,
                reportedPrescriber: prescriber.trim() || null,
                medication: body.medications[0],
              }
            : body;
        })();
      const context = commands.pending?.context || { patientId: target, patientName: name };
      const response = await commands.submit<{ prescriptionId: string }>(path, body, context);
      if (api.current()?.userId !== session?.userId) return;
      setSaved({ id: response.prescriptionId, ...context });
      if (personal) await refreshReminders();
    });
  useEffect(() => {
    pageRef.current?.scrollTo({ y: 0, animated: false });
  }, [step, index, commands.pending?.id, saved?.id]);
  const reviewBody = commands.pending?.body;
  const reviewDrugs = (
    reviewBody
      ? (reviewBody.medications as ReturnType<typeof treatmentBody>['medications'] | undefined) || [
          reviewBody.medication as ReturnType<typeof treatmentBody>['medications'][number],
        ]
      : drugs
  ).filter(Boolean);
  if (
    !personal &&
    patientId &&
    commands.pending?.context &&
    commands.pending.context.patientId !== patientId
  )
    return (
      <Page>
        <Notice tone="warning">
          {w(
            'A saved request belongs to another patient. Open its patient context to review and retry it.',
            'طلب الحفظ السابق يخص مريضًا آخر. افتح سياقه الصحيح لمراجعته وإعادة إرساله.',
          )}
        </Notice>
        <Copy bold>{commands.pending.context.patientName}</Copy>
        <Button
          title={w('Open the saved request', 'فتح طلب الحفظ السابق')}
          onPress={() => navigate('compose', commands.pending!.context)}
        />
      </Page>
    );
  if (saved)
    return (
      <Page>
        <Notice tone="success">{w('Saved successfully', 'تم الحفظ بنجاح')}</Notice>
        <Copy>
          {personal
            ? w(
                'Your medicine and its schedule are saved. Enable reminders in Settings if needed.',
                'دواؤك ومواعيده اتحفظوا. فعّل التذكيرات من الإعدادات لو محتاج.',
              )
            : w(
                'Prescription saved. The patient chooses whether to turn it into reminders.',
                'تم حفظ الروشتة. المريض يختار بنفسه تحويلها لتذكيرات.',
              )}
        </Copy>
        <Button
          title={w('View saved record', 'عرض السجل المحفوظ')}
          onPress={() =>
            navigate(
              'prescription',
              {
                patientId: saved.patientId,
                patientName: saved.patientName,
                prescriptionId: saved.id,
              },
              { replace: true },
            )
          }
        />
        <Button
          secondary
          title={w('Finish', 'إنهاء')}
          onPress={() => navigate(personal ? 'treatment' : 'patients')}
        />
      </Page>
    );
  return (
    <Page scrollRef={pageRef}>
      <Copy heading>
        {personal
          ? w(
              prescriptionId ? 'Edit my reminder' : 'Add a medicine',
              prescriptionId ? 'تعديل تذكيري' : 'إضافة دواء',
            )
          : w('Write a prescription', 'كتابة روشتة')}
      </Copy>
      {!commands.ready || original.loading ? (
        <Busy />
      ) : (
        <>
          {commands.pending && (
            <Notice tone="warning">
              {w(
                'A save is waiting for confirmation. Retry the same saved request. Editing stays locked until its result is known.',
                'في طلب حفظ محتاج تأكيد نتيجته. أعد إرسال نفس الطلب المحفوظ؛ التعديل مقفول لحد ما نعرف النتيجة.',
              )}
            </Notice>
          )}
          {!commands.pending && (
            <>
              <Copy muted>
                {w('Step', 'الخطوة')} {step + 1} / 3 ·{' '}
                {step === 0
                  ? w('Basics', 'البيانات الأساسية')
                  : step === 1
                    ? w('Medicine and dose times', 'الدواء ومواعيد جرعاته')
                    : w('Review', 'المراجعة')}
              </Copy>
              {personal && (
                <Notice>
                  {w(
                    'Copy an existing medicine’s instructions. This records a personal reminder; the app does not prescribe or calculate a dose.',
                    'انقل تعليمات دواء موجود عندك. ده تذكير شخصي؛ التطبيق مش بيختار علاج ولا بيحسب جرعة.',
                  )}
                </Notice>
              )}
              {!personal && name && (
                <Card>
                  <Copy muted>{w('Prescription for', 'الروشتة للمريض')}</Copy>
                  <Copy bold>{name}</Copy>
                </Card>
              )}
              {step === 0 && (
                <Card>
                  {!personal && !patientId && (
                    <>
                      <Copy bold>{t('selectPatient')}</Copy>
                      {relations.loading && <Busy />}
                      {!!relations.error && (
                        <Button title={t('tryAgain')} onPress={relations.reload} />
                      )}
                      {relations.data
                        ?.filter((r) => r.status === 'accepted')
                        .map((r) => (
                          <Button
                            key={r.id}
                            secondary={patient !== r.patientId}
                            title={r.patientName}
                            onPress={() => {
                              setPatient(r.patientId);
                              setName(r.patientName);
                            }}
                          />
                        ))}
                      <Paging page={relations} />
                      {relations.data?.length === 0 && (
                        <Button
                          title={w('Request patient access', 'طلب مشاركة من مريض')}
                          onPress={() => navigate('request')}
                        />
                      )}
                    </>
                  )}
                  {!personal ? (
                    <Field
                      label={w('Diagnosis (optional)', 'التشخيص (اختياري)')}
                      value={diagnosis}
                      onChangeText={setDiagnosis}
                      maxLength={255}
                    />
                  ) : (
                    <Field
                      label={w(
                        'Doctor written on your instructions (optional)',
                        'الطبيب المذكور في تعليماتك (اختياري)',
                      )}
                      value={prescriber}
                      onChangeText={setPrescriber}
                      maxLength={255}
                    />
                  )}
                  <CalendarField
                    label={w('Start date', 'تاريخ البداية')}
                    value={start}
                    onChange={setStart}
                    disabled={busy}
                  />
                  <Button
                    quiet
                    title={w('Start today', 'البداية النهارده')}
                    onPress={() =>
                      setStart(localDate(new Date(), profile.data?.timezone || 'Africa/Cairo'))
                    }
                  />
                  <CalendarField
                    label={w('End date (optional)', 'تاريخ النهاية (اختياري)')}
                    value={end}
                    onChange={setEnd}
                    optional
                    disabled={busy}
                  />
                  <Copy muted>
                    {w(
                      'Dose times follow the patient’s treatment timezone.',
                      'مواعيد الجرعات بتتبع التوقيت المحدد في ملف المريض.',
                    )}{' '}
                    {profile.data?.timezone || 'Africa/Cairo'}
                  </Copy>
                </Card>
              )}
              {step === 1 && (
                <>
                  {!personal && (
                    <Row>
                      {drugs.map((drug, i) => (
                        <Button
                          key={drug.key}
                          title={w('Medicine', 'الدواء') + ' ' + (i + 1)}
                          secondary={index !== i}
                          onPress={() =>
                            run(async () => {
                              validateDrug();
                              setIndex(i);
                            })
                          }
                        />
                      ))}
                    </Row>
                  )}
                  <MedicationEditor value={drugs[index]} onChange={update} disabled={busy} />
                  {!personal && drugs.length < 10 && (
                    <Button
                      secondary
                      icon="plus"
                      title={w(
                        'Save this medicine and add another',
                        'حفظ الدواء ده وإضافة دواء آخر',
                      )}
                      onPress={() =>
                        run(async () => {
                          validateDrug();
                          setDrugs((items) => [...items, freshDrug()]);
                          setIndex(drugs.length);
                        })
                      }
                    />
                  )}
                  {drugs.length > 1 && (
                    <Button
                      quiet
                      danger
                      title={w('Remove this medicine', 'حذف الدواء ده')}
                      onPress={() => {
                        setDrugs((items) => items.filter((_, i) => i !== index));
                        setIndex(0);
                      }}
                    />
                  )}
                </>
              )}
            </>
          )}
          {(step === 2 || commands.pending) && (
            <>
              <Copy bold>{w('Review before saving', 'راجع قبل الحفظ')}</Copy>
              <Card>
                {!personal && (
                  <Copy>
                    {w('Patient', 'المريض')}:{' '}
                    {commands.pending
                      ? commands.pending.context?.patientName || String(reviewBody?.patientId)
                      : name || target}
                  </Copy>
                )}
                <Copy>{String(reviewBody?.diagnosis || diagnosis || '')}</Copy>
                <Copy muted>
                  {String(reviewBody?.startDate || start)} —{' '}
                  {String(reviewBody?.endDate || end || t('noEndDate'))}
                </Copy>
              </Card>
              {reviewDrugs.map((drug, i) => (
                <Card key={i}>
                  <Copy bold>{drug.drugName}</Copy>
                  <Copy>{drug.dosage}</Copy>
                  {drug.instructions && <Copy>{drug.instructions}</Copy>}
                  {drug.schedules.map((slot, n) => (
                    <Copy key={n}>
                      {t(slot.frequency)}
                      {slot.frequency !== 'as_needed'
                        ? ' · ' + displayTime(slot.time, language)
                        : ''}
                      {slot.days.length
                        ? ' · ' +
                          slot.days
                            .map(
                              (day) => ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][day - 1],
                            )
                            .join(', ')
                        : ''}
                    </Copy>
                  ))}
                  <Copy muted>
                    {w('Duration in days', 'المدة بالأيام')}: {drug.totalDays || t('noEndDate')}
                  </Copy>
                  {!commands.pending && (
                    <Button
                      quiet
                      title={w('Edit this medicine and its times', 'تعديل الدواء ومواعيده')}
                      disabled={busy}
                      onPress={() => {
                        setIndex(i);
                        setStep(1);
                      }}
                    />
                  )}
                </Card>
              ))}
            </>
          )}
          {step < 2 && !commands.pending ? (
            <Button
              title={w('Continue', 'متابعة')}
              onPress={next}
              disabled={busy || !!original.error || !profileReady}
            />
          ) : (
            <Button
              title={
                busy
                  ? t('loading')
                  : commands.pending
                    ? w('Retry the same save', 'إعادة محاولة نفس الحفظ')
                    : personal
                      ? w('Save reminder', 'حفظ التذكير')
                      : w('Save prescription', 'حفظ الروشتة')
              }
              onPress={save}
              disabled={busy}
            />
          )}
          {step > 0 && !commands.pending && (
            <Button
              quiet
              title={w('Previous step', 'الخطوة السابقة')}
              onPress={() => setStep(step - 1)}
            />
          )}
          {!!original.error && <Button title={t('tryAgain')} onPress={original.reload} />}
          {!!profile.error && !profileReady && (
            <Button title={t('tryAgain')} onPress={profile.reload} />
          )}
        </>
      )}
    </Page>
  );
}
