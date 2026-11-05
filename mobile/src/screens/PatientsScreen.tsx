import React, { useState } from 'react';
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
  const { session, t } = useApp(),
    w = useWords();
  const [query, setQuery] = useState('');
  const doctor = session?.role === 'doctor';
  const relations = usePage<ClinicalRelation | CaregiverRelation>(
    doctor ? '/api/doctor-patient-relations' : '/caregivers',
  );
  const accepted = relations.data?.filter((item) => item.status === 'accepted') ?? [];
  const name = (item: ClinicalRelation | CaregiverRelation) =>
    item.patientName || w('Shared patient', 'مريض مشارك');
  const id = (item: ClinicalRelation | CaregiverRelation) =>
    'patientId' in item ? item.patientId : item.patientUserId;
  return (
    <Page>
      <Copy heading>{w('My patients', 'المرضى')}</Copy>
      <Copy muted>
        {w(
          'Open a patient to see their medicines and treatment record.',
          'افتح ملف المريض لعرض أدويته وسجله العلاجي.',
        )}
      </Copy>
      <Field
        label={w('Find a patient on this page', 'ابحث عن مريض في الصفحة')}
        value={query}
        onChangeText={setQuery}
      />
      <Button
        icon="plus"
        title={w('Add a patient', 'إضافة مريض')}
        onPress={() => navigate('request')}
      />
      {relations.loading && <Busy />}
      {!!relations.error && (
        <Empty title={t('connection')} action={t('tryAgain')} onPress={relations.reload} />
      )}
      {relations.data && accepted.length === 0 && (
        <Empty
          title={w('No shared patients yet', 'لا يوجد مرضى مشاركون بعد')}
          body={w(
            'Send a request using the patient’s shared ID. Their approval is required.',
            'أرسل طلبًا باستخدام معرّف المريض. لازم المريض يوافق قبل عرض بياناته.',
          )}
        />
      )}
      <View style={{ borderRadius: 22, overflow: 'hidden' }}>
        {accepted
          .filter((item) =>
            name(item).toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()),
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
      {query &&
        accepted.length > 0 &&
        !accepted.some((item) =>
          name(item).toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()),
        ) && (
          <Copy muted>
            {w(
              'No matches on this page. Try another page.',
              'لا توجد نتائج في الصفحة. جرّب صفحة تانية.',
            )}
          </Copy>
        )}
      {relations.data?.some((item) => item.status === 'pending') && (
        <>
          <Copy bold>{w('Waiting for approval', 'في انتظار الموافقة')}</Copy>
          {relations.data
            .filter((item) => item.status === 'pending')
            .map((item) => (
              <Card key={item.id}>
                <Copy muted>
                  {w('Patient ID', 'معرّف المريض')}: {id(item)}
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
      <Paging page={relations} />
      <Button quiet title={t('refresh')} onPress={relations.reload} />
    </Page>
  );
}
