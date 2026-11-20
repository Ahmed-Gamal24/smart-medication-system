import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useApp } from '../AppContext';
import {
  Button,
  Busy,
  Card,
  Copy,
  Empty,
  Field,
  MenuRow,
  Page,
  StatusBadge,
  useWords,
} from '../components/ui';
import { usePage } from '../components/usePage';
import { Paging } from '../components/Paging';
import type { CaregiverRelation, ClinicalRelation } from '../core/types';
import type { Navigate } from '../core/navigation';
export function PatientsScreen({ navigate }: { navigate: Navigate }) {
  const { session, user, t } = useApp(),
    w = useWords();
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState('');
  const doctor = session?.role === 'doctor';
  useEffect(() => {
    const timer = setTimeout(() => setSearch(query.trim()), 300);
    return () => clearTimeout(timer);
  }, [query]);
  const relations = usePage<ClinicalRelation | CaregiverRelation>(
    doctor
      ? '/api/doctor-patient-relations?status=accepted&q=' + encodeURIComponent(search)
      : '/caregivers',
  );
  const pending = usePage<ClinicalRelation>(
    doctor ? '/api/doctor-patient-relations?status=pending' : null,
  );
  const searching = doctor && query.trim() !== search;
  const accepted = relations.data?.filter((item) => item.status === 'accepted') ?? [];
  const name = (item: ClinicalRelation | CaregiverRelation) =>
    item.patientName || w('Shared patient', 'مريض مشارك');
  const id = (item: ClinicalRelation | CaregiverRelation) =>
    'patientId' in item ? item.patientId : item.patientUserId;
  return (
    <Page>
      <Copy muted>
        {w('Welcome', 'أهلًا')} {user?.fullName?.split(' ')[0]}
      </Copy>
      <Copy heading>
        {doctor
          ? w('Your patients, in focus.', 'كل مريض، بصورة أوضح.')
          : w('Who are you following?', 'بتتابع مين النهارده؟')}
      </Copy>
      <Copy muted>
        {w(
          'Open a patient to see their medicines and treatment record.',
          'افتح ملف المريض لعرض أدويته وسجله العلاجي.',
        )}
      </Copy>
      {(doctor || accepted.length > 4 || !!query) && (
        <Field
          label={
            doctor
              ? w('Search all my patients by name', 'ابحث باسم المريض')
              : w('Find a patient on this page', 'ابحث عن مريض في الصفحة')
          }
          value={query}
          onChangeText={setQuery}
          maxLength={120}
        />
      )}
      {!!query && (
        <Button quiet title={w('Clear search', 'مسح البحث')} onPress={() => setQuery('')} />
      )}
      <Button
        icon="plus"
        title={w('Add a patient', 'إضافة مريض')}
        onPress={() => navigate('request')}
      />
      {(relations.loading || searching) && <Busy />}
      {!!relations.error && (
        <Empty title={t('connection')} action={t('tryAgain')} onPress={relations.reload} />
      )}
      {!searching && relations.data && accepted.length === 0 && !(doctor && search) && (
        <Empty
          title={w('No shared patients yet', 'لا يوجد مرضى مشاركون بعد')}
          body={w(
            'Scan the patient’s QR to send a request. Their approval is required.',
            'امسح رمز المريض لإرسال طلب. لازم المريض يوافق قبل عرض بياناته.',
          )}
        />
      )}
      <View style={{ borderRadius: 22, overflow: 'hidden' }}>
        {(!searching ? accepted : [])
          .filter(
            (item) =>
              doctor || name(item).toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()),
          )
          .map((item) => (
            <MenuRow
              key={item.id}
              icon="person"
              title={name(item)}
              detail={w('Sharing accepted · open record', 'المشاركة مقبولة · فتح الملف')}
              onPress={() => navigate('patient', { patientId: id(item), patientName: name(item) })}
            />
          ))}
      </View>
      {!searching &&
        relations.data &&
        query &&
        (doctor
          ? accepted.length === 0
          : accepted.length > 0 &&
            !accepted.some((item) =>
              name(item).toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()),
            )) && (
          <Copy muted>
            {doctor
              ? w(
                  'No matching patients. Try another name.',
                  'لا يوجد مريض بهذا الاسم. جرّب اسمًا آخر.',
                )
              : w(
                  'No matches on this page. Try another page.',
                  'لا توجد نتائج في الصفحة. جرّب صفحة تانية.',
                )}
          </Copy>
        )}
      {(doctor ? pending.data : relations.data)?.some((item) => item.status === 'pending') && (
        <>
          <Copy bold>{w('Waiting for approval', 'في انتظار الموافقة')}</Copy>
          {(doctor ? pending.data : relations.data)!
            .filter((item) => item.status === 'pending')
            .map((item) => (
              <Card key={item.id}>
                <Copy muted>
                  {w('Request reference', 'مرجع الطلب')}: {id(item).slice(-6).toUpperCase()}
                </Copy>
                <StatusBadge
                  status="pending"
                  label={w(
                    'Request sent · no record access',
                    'الطلب مُرسل · لا توجد صلاحية لعرض السجل',
                  )}
                />
              </Card>
            ))}
        </>
      )}
      {doctor && pending.loading && <Busy />}
      {doctor && !!pending.error && (
        <Button
          secondary
          title={w('Retry pending requests', 'إعادة تحميل الطلبات المنتظرة')}
          onPress={pending.reload}
        />
      )}
      {doctor && <Paging page={pending} />}
      <Paging page={relations} />
      <Button
        quiet
        title={t('refresh')}
        onPress={() => {
          relations.reload();
          pending.reload();
        }}
      />
    </Page>
  );
}
