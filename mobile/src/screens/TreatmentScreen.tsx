import { OfflineNotice } from '../components/OfflineNotice';
import { DetailRow, MedicineSummary } from '../components/RecordDetails';
import { specialtyLabel } from '../reference/catalog';
import React, { useState } from 'react';
import { View } from 'react-native';
import { useApp } from '../AppContext';
import {
  Button,
  Busy,
  Card,
  Choices,
  Copy,
  Empty,
  Field,
  MenuRow,
  Page,
  palette,
  StatusBadge,
  useWords,
} from '../components/ui';
import { usePage } from '../components/usePage';
import { useResource } from '../components/useResource';
import { Paging } from '../components/Paging';
import { PrescriptionActions } from '../components/PrescriptionActions';
import { displayDate, localDate } from '../core/dates';
import { displayTime } from '../core/time';
import { currentMedicines } from '../core/product';
import type { Navigate, RouteParams } from '../core/navigation';
import type { PatientProfile, Treatment, Visit } from '../core/types';
export function TreatmentScreen({
  navigate,
  record = false,
  patientId,
  patientName,
}: RouteParams & { navigate: Navigate; record?: boolean }) {
  const { session, t, language } = useApp(),
    w = useWords();
  const [status, setStatus] = useState<'all' | 'active' | 'completed' | 'cancelled'>(
    record ? 'all' : 'active',
  );
  const [query, setQuery] = useState('');
  const [view, setView] = useState<'medicines' | 'prescriptions'>('medicines');
  const target = patientId || (session?.role === 'patient' ? session.userId : undefined);
  const profile = useResource<PatientProfile>(target ? '/patients/by-user/' + target : null);
  const treatments = usePage<Treatment>(
    '/api/treatments?' +
      (target ? 'patientId=' + target + '&' : '') +
      (status === 'all' || (view === 'prescriptions' && session?.role === 'patient' && !record)
        ? ''
        : 'status=' + status),
    10,
  );
  const visits = usePage<Visit>(
    record && target ? '/api/patient-visits?patientId=' + target : null,
    10,
  );
  const today = localDate(new Date(), profile.data?.timezone || 'Africa/Cairo');
  const context = { patientId: target, patientName };
  const own = session?.role === 'patient' && target === session.userId;
  const filtered =
    treatments.data?.filter((rx) =>
      [rx.diagnosis, rx.doctorName, rx.reportedPrescriber, ...rx.medications.map((d) => d.drugName)]
        .join(' ')
        .toLocaleLowerCase()
        .includes(query.trim().toLocaleLowerCase()),
    ) || [];
  const medicines = currentMedicines(filtered, today);
  const future = filtered.flatMap((rx) =>
    rx.startDate > today && rx.status === 'active'
      ? rx.medications.filter((drug) => drug.active).map((drug) => ({ rx, drug }))
      : [],
  );
  const medicineList = own && !record && view === 'medicines';
  return (
    <Page>
      {treatments.offline && <OfflineNotice savedAt={treatments.savedAt} />}
      <Copy heading>
        {record
          ? w('Treatment record', 'السجل العلاجي')
          : medicineList
            ? w('My medicines', 'أدويتي')
            : w('Prescriptions', 'الروشتات')}
      </Copy>
      <Copy muted>
        {medicineList
          ? w('Your current medicines and their instructions', 'أدويتك الحالية وتعليماتها')
          : w(
              'Author, diagnosis and medicines for every recorded course.',
              'الطبيب والتشخيص والأدوية لكل روشتة مسجّلة.',
            )}
      </Copy>
      {own && !record && (
        <Choices
          options={['medicines', 'prescriptions'] as const}
          value={view}
          onChange={setView}
          label={(value) =>
            value === 'medicines' ? w('My medicines', 'أدويتي') : w('My prescriptions', 'روشتاتي')
          }
        />
      )}
      {own && !medicineList && (
        <Copy muted>
          {w(
            'Open ⋮ on a prescription to choose reminders or share a PDF.',
            'افتح ⋮ على الروشتة لاختيار التذكيرات أو مشاركة PDF.',
          )}
        </Copy>
      )}
      {record && (
        <Choices
          options={['all', 'active', 'completed', 'cancelled'] as const}
          value={status}
          onChange={setStatus}
          label={(value) => t(value)}
        />
      )}
      {!medicineList && ((treatments.data?.length ?? 0) > 3 || !!query) && (
        <Field
          label={w(
            'Search this page by doctor, diagnosis or medicine',
            'ابحث في الصفحة بالطبيب أو التشخيص أو الدواء',
          )}
          value={query}
          onChangeText={setQuery}
        />
      )}
      {medicineList && (
        <Button
          icon="plus"
          title={w('Add a medicine', 'إضافة دواء')}
          onPress={() => navigate('personal')}
        />
      )}
      {!record && session?.role === 'doctor' && (
        <Button
          icon="plus"
          title={w('Write a prescription', 'كتابة روشتة')}
          onPress={() => navigate('compose', context)}
        />
      )}
      {treatments.loading && <Busy />}
      {!!treatments.error && (
        <Empty title={t('connection')} action={t('tryAgain')} onPress={treatments.reload} />
      )}
      {treatments.data &&
        (!filtered.length || (medicineList && !medicines.length && !future.length)) && (
          <Empty
            title={w('No medicines or prescriptions here yet', 'لا توجد أدوية أو روشتات هنا بعد')}
            body={
              own
                ? w(
                    'Add your medicine as a personal reminder, or show your QR to your doctor.',
                    'أضف دواءك كتذكير شخصي، أو اعرض رمز QR لطبيبك.',
                  )
                : w(
                    'Only records shared through this service appear here.',
                    'تظهر هنا السجلات المشاركة من خلال التطبيق فقط.',
                  )
            }
          />
        )}
      {medicineList
        ? medicines.map(({ rx, drug }) => (
            <Card key={drug.id}>
              <MedicineSummary
                drug={drug}
                source={{
                  label: rx.source === 'personal' ? w('Source', 'المصدر') : w('Doctor', 'الطبيب'),
                  value:
                    rx.source === 'personal'
                      ? w('Personal reminder', 'تذكير شخصي')
                      : rx.doctorName || w('Not recorded', 'غير مسجّل'),
                }}
              />
              <Copy muted>
                {rx.remindersEnabled
                  ? w('Included in my reminders', 'ضمن تذكيراتي')
                  : w(
                      'Reminders off · choose from the prescription',
                      'التذكيرات متوقفة · فعّلها من الروشتة',
                    )}
              </Copy>
              <Button
                quiet
                title={w('Medicine details', 'تفاصيل الدواء')}
                onPress={() =>
                  navigate('medicine', { ...context, prescriptionId: rx.id, medicationId: drug.id })
                }
              />
            </Card>
          ))
        : filtered.map((rx) => (
            <Card key={rx.id}>
              {!target && session?.role === 'doctor' && <Copy bold>{rx.patientName}</Copy>}
              <View
                style={{
                  flexDirection: language === 'ar' ? 'row-reverse' : 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                }}
              >
                <View style={{ flex: 1, gap: 6 }}>
                  <StatusBadge status={rx.status} />
                </View>
                <PrescriptionActions treatment={rx} onChanged={treatments.reload} />
              </View>
              {own && (
                <Copy muted>
                  {rx.remindersEnabled
                    ? w('Included in my reminders', 'ضمن تذكيراتي')
                    : w('Reminders off', 'التذكيرات متوقفة')}
                </Copy>
              )}
              <DetailRow
                label={rx.source === 'personal' ? w('Source', 'المصدر') : w('Doctor', 'الطبيب')}
                value={
                  rx.source === 'personal'
                    ? w('Personal reminder · patient reported', 'تذكير شخصي · أضافه المريض')
                    : rx.doctorName
                }
              />
              {rx.source !== 'personal' && (
                <DetailRow
                  label={w('Specialty', 'التخصص')}
                  value={
                    rx.doctorSpecialty
                      ? specialtyLabel(rx.doctorSpecialty, language)
                      : w('Not recorded', 'غير مسجّل')
                  }
                />
              )}
              <DetailRow
                label={w('Diagnosis', 'التشخيص')}
                value={rx.diagnosis || w('No diagnosis recorded', 'لا يوجد تشخيص مسجّل')}
              />
              <DetailRow
                label={w('Prescription date', 'تاريخ الروشتة')}
                value={displayDate(rx.startDate, language)}
              />
              <Copy bold>
                {w('Prescribed medicines', 'أدوية الروشتة')} ({rx.medications.length})
              </Copy>
              {rx.medications.slice(0, 3).map((drug) => (
                <View
                  key={drug.id}
                  style={{ padding: 14, borderRadius: 14, backgroundColor: palette.paper }}
                >
                  <MedicineSummary drug={drug} compact />
                </View>
              ))}
              {rx.medications.length > 3 && (
                <Copy muted>
                  {w(
                    `${rx.medications.length - 3} more medicine(s) in full details`,
                    `${rx.medications.length - 3} أدوية أخرى في التفاصيل`,
                  )}
                </Copy>
              )}
              <Button
                quiet
                title={w('Open full record', 'فتح السجل كاملًا')}
                onPress={() => navigate('prescription', { ...context, prescriptionId: rx.id })}
              />
            </Card>
          ))}
      {medicineList && future.length > 0 && (
        <>
          <Copy bold>{w('Starts later', 'علاج يبدأ لاحقًا')}</Copy>
          {future.map(({ rx, drug }) => (
            <Card key={drug.id}>
              <MedicineSummary drug={drug} />
              <Copy muted>
                {w('Starts', 'البداية')}: {displayDate(rx.startDate, language)}
              </Copy>
              <Button
                quiet
                title={w('View instructions', 'عرض التعليمات')}
                onPress={() =>
                  navigate('medicine', { ...context, prescriptionId: rx.id, medicationId: drug.id })
                }
              />
            </Card>
          ))}
        </>
      )}
      <Paging page={treatments} />
      {medicineList && (
        <MenuRow
          icon="file"
          title={w('Past prescriptions and treatment', 'الروشتات والعلاجات السابقة')}
          onPress={() => navigate('record')}
        />
      )}
      {record && (
        <>
          <Copy bold>{w('Reported visits', 'الزيارات المسجّلة')}</Copy>
          {own && (
            <Button
              secondary
              icon="plus"
              title={w('Record a visit', 'تسجيل زيارة')}
              onPress={() => navigate('visit')}
            />
          )}
          {visits.loading && <Busy />}
          {!!visits.error && (
            <Empty title={t('connection')} action={t('tryAgain')} onPress={visits.reload} />
          )}
          {visits.data?.length === 0 && (
            <Copy muted>{w('No visits recorded.', 'لا توجد زيارات مسجّلة.')}</Copy>
          )}
          {visits.data?.map((visit) => (
            <MenuRow
              key={visit.id}
              icon="file"
              title={visit.reportedDoctor}
              detail={
                displayDate(visit.visitedOn, language) +
                ' · ' +
                w('Reported by patient', 'سجّلها المريض')
              }
              onPress={() => navigate('visit-detail', { ...context, visitId: visit.id })}
            />
          ))}
          <Paging page={visits} />
        </>
      )}
      <Button
        quiet
        title={t('refresh')}
        onPress={() => {
          treatments.reload();
          visits.reload();
        }}
      />
    </Page>
  );
}
