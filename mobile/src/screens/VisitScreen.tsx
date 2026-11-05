import React, { useEffect, useRef, useState } from 'react';
import { useApp } from '../AppContext';
import {
  Button,
  Busy,
  Card,
  Copy,
  Empty,
  Field,
  Notice,
  Page,
  useAction,
  useWords,
} from '../components/ui';
import { usePage } from '../components/usePage';
import { useResource } from '../components/useResource';
import { CalendarField } from '../components/CalendarField';
import { usePendingWrite } from '../components/usePendingWrite';
import { Paging } from '../components/Paging';
import { displayDate, localDate, validDate } from '../core/dates';
import { ApiError, UserFacingError } from '../core/client';
import type { Navigate, RouteParams } from '../core/navigation';
import type { PatientProfile, Treatment, Visit } from '../core/types';
export function VisitScreen({
  navigate,
  visitId,
  patientId,
  patientName,
}: RouteParams & { navigate: Navigate }) {
  const { session, t, language } = useApp(),
    w = useWords(),
    { busy, run } = useAction();
  const [date, setDate] = useState(
      localDate(new Date(), Intl.DateTimeFormat().resolvedOptions().timeZone || 'Africa/Cairo'),
    ),
    [doctor, setDoctor] = useState(''),
    [place, setPlace] = useState(''),
    [notes, setNotes] = useState(''),
    [rx, setRx] = useState(''),
    [saved, setSaved] = useState<string | null>(null);
  const commands = usePendingWrite('visit');
  const profile = useResource<PatientProfile>(
    !visitId ? '/patients/by-user/' + session?.userId : null,
  );
  const initializedDate = useRef(false);
  const profileReady =
    !!profile.data || (profile.error instanceof ApiError && profile.error.status === 404);
  useEffect(() => {
    if (!initializedDate.current && profileReady) {
      initializedDate.current = true;
      setDate(localDate(new Date(), profile.data?.timezone || 'Africa/Cairo'));
    }
  }, [profile.data, profileReady]);
  const record = useResource<Visit>(visitId ? '/api/patient-visits/' + visitId : null);
  const prescriptions = usePage<Treatment>(!visitId ? '/api/treatments' : null, 10);
  const save = () =>
    run(async () => {
      if (
        !commands.pending &&
        (!validDate(date) ||
          date > localDate(new Date(), profile.data?.timezone || 'Africa/Cairo') ||
          !doctor.trim())
      )
        throw new UserFacingError(
          w(
            'Enter the doctor and a valid past or current visit date.',
            'اكتب اسم الطبيب وتاريخ زيارة صحيح في الماضي أو النهارده.',
          ),
        );
      const result = await commands.submit<Visit>('/api/patient-visits', {
        visitedOn: date,
        reportedDoctor: doctor.trim(),
        place: place.trim() || null,
        notes: notes.trim() || null,
        prescriptionId: rx || null,
      });
      setSaved(result.id);
    });
  if (visitId)
    return (
      <Page>
        <Copy heading>{w('Visit record', 'تسجيل الزيارة')}</Copy>
        {record.loading && <Busy />}
        {!!record.error && (
          <Empty title={t('connection')} action={t('tryAgain')} onPress={record.reload} />
        )}
        {record.data && (
          <>
            <Notice>
              {w(
                'Reported by the patient. This does not verify attendance or doctor approval.',
                'سجّلها المريض. ده مش إثبات حضور ولا موافقة من الطبيب.',
              )}
            </Notice>
            <Card>
              <Copy bold>{record.data.reportedDoctor}</Copy>
              <Copy>{displayDate(record.data.visitedOn, language)}</Copy>
              {record.data.place && <Copy>{record.data.place}</Copy>}
              {record.data.notes && <Copy>{record.data.notes}</Copy>}
            </Card>
            {record.data.prescriptionId && (
              <Button
                title={w('Linked prescription', 'الروشتة المرتبطة')}
                onPress={() =>
                  navigate('prescription', {
                    patientId,
                    patientName,
                    prescriptionId: record.data!.prescriptionId,
                  })
                }
              />
            )}
          </>
        )}
      </Page>
    );
  if (saved)
    return (
      <Page>
        <Notice tone="success">{w('Visit recorded', 'تم تسجيل الزيارة')}</Notice>
        <Button
          title={w('View saved visit', 'عرض الزيارة المسجّلة')}
          onPress={() => navigate('visit-detail', { visitId: saved }, { replace: true })}
        />
        <Button
          secondary
          title={w('My treatment record', 'سجلي العلاجي')}
          onPress={() => navigate('record')}
        />
      </Page>
    );
  return (
    <Page>
      <Copy heading>{w('Record a visit', 'تسجيل زيارة')}</Copy>
      <Copy muted>
        {w(
          'Record a visit that already happened. This is not appointment booking.',
          'سجّل زيارة حصلت بالفعل. دي مش خدمة لحجز المواعيد.',
        )}
      </Copy>
      {!commands.ready ? (
        <Busy />
      ) : commands.pending ? (
        <Notice tone="warning">
          {w(
            'A saved visit is waiting for confirmation. Retry the same request.',
            'في زيارة محفوظة محتاجة تأكيد النتيجة. أعد نفس الطلب.',
          )}
        </Notice>
      ) : (
        <>
          <CalendarField
            label={w('Visit date', 'تاريخ الزيارة')}
            value={date}
            onChange={setDate}
            disabled={busy || !profileReady}
          />
          <Copy muted>{profile.data?.timezone || 'Africa/Cairo'}</Copy>
          <Field
            label={w('Doctor name', 'اسم الطبيب')}
            value={doctor}
            onChangeText={setDoctor}
            maxLength={255}
          />
          <Field
            label={w('Place (optional)', 'المكان (اختياري)')}
            value={place}
            onChangeText={setPlace}
            maxLength={255}
          />
          <Field
            label={w('Notes (optional)', 'ملاحظات (اختياري)')}
            value={notes}
            onChangeText={setNotes}
            multiline
            maxLength={4000}
          />
          <Copy bold>{w('Link a prescription (optional)', 'ربط روشتة (اختياري)')}</Copy>
          <Button
            secondary={!rx}
            title={w('No linked prescription', 'بدون روشتة مرتبطة')}
            onPress={() => setRx('')}
          />
          {prescriptions.loading && <Busy />}
          {!!prescriptions.error && <Button title={t('tryAgain')} onPress={prescriptions.reload} />}
          {prescriptions.data?.map((item) => (
            <Button
              key={item.id}
              secondary={rx !== item.id}
              title={
                (item.source === 'personal'
                  ? w('Personal reminder', 'تذكير شخصي')
                  : item.doctorName || '') +
                ' · ' +
                displayDate(item.startDate, language)
              }
              onPress={() => setRx(item.id)}
            />
          ))}
          <Paging page={prescriptions} />
        </>
      )}
      {!!profile.error && !profileReady && (
        <Empty title={t('connection')} action={t('tryAgain')} onPress={profile.reload} />
      )}
      <Button
        title={
          commands.pending
            ? w('Retry the same save', 'إعادة نفس الحفظ')
            : w('Save visit', 'حفظ الزيارة')
        }
        onPress={save}
        disabled={busy || !commands.ready || (!commands.pending && !profileReady)}
      />
    </Page>
  );
}
