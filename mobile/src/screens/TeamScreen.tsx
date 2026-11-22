import { useResource } from '../components/useResource';
import React, { useState } from 'react';
import { Alert, Switch, View } from 'react-native';
import { useApp } from '../AppContext';
import { UserFacingError } from '../core/client';
import {
  Button,
  Busy,
  Card,
  Choices,
  Copy,
  Empty,
  Field,
  Notice,
  Page,
  StatusBadge,
  useAction,
  useWords,
} from '../components/ui';
import { usePage } from '../components/usePage';
import { Paging } from '../components/Paging';
import type { CaregiverRelation, ClinicalRelation } from '../core/types';
import type { Navigate } from '../core/navigation';
import { PatientScanner } from '../components/PatientScanner';
import { parsePatientCode } from '../core/patientCode';
export function TeamScreen({
  requestOnly = false,
  relationId,
  navigate,
}: {
  requestOnly?: boolean;
  relationId?: string;
  navigate?: Navigate;
}) {
  const { api, session, t } = useApp(),
    w = useWords(),
    { busy, run } = useAction();
  const [patientId, setPatient] = useState(''),
    [relationType, setRelationType] = useState('family'),
    [sent, setSent] = useState(false),
    [scanning, setScanning] = useState(false),
    [manual, setManual] = useState(false),
    [scanned, setScanned] = useState(false);
  const clinical = usePage<ClinicalRelation>(
    !requestOnly && !relationId ? '/api/doctor-patient-relations' : null,
  );
  const focused = useResource<ClinicalRelation>(
    relationId ? '/api/doctor-patient-relations/' + relationId : null,
  );
  const caregivers = usePage<CaregiverRelation>(
    !requestOnly && !relationId && session?.role !== 'doctor' ? '/caregivers' : null,
  );
  const change = (action: () => Promise<void>, revoking = false) => {
    const apply = () => run(action);
    if (revoking)
      Alert.alert(
        w('Stop sharing?', 'إيقاف المشاركة؟'),
        w('Access to the shared patient record will end.', 'صلاحية الوصول للسجل المشترك هتنتهي.'),
        [
          { text: t('cancel'), style: 'cancel' },
          { text: w('Stop sharing', 'إيقاف المشاركة'), style: 'destructive', onPress: apply },
        ],
      );
    else apply();
  };
  const respond = (id: string, status: string) =>
    change(async () => {
      await api.request('/api/doctor-patient-relations/' + id, 'PUT', { status });
      clinical.reload();
      focused.reload();
    }, status === 'revoked');
  const caregiverRespond = (
    item: CaregiverRelation,
    status: string,
    alerts = item.canReceiveAlerts,
  ) =>
    change(async () => {
      await api.request('/caregivers/' + item.id, 'PUT', {
        patientUserId: item.patientUserId,
        caregiverUserId: item.caregiverUserId,
        relationType: item.relationType || 'family',
        status,
        canReceiveAlerts: alerts,
      });
      caregivers.reload();
    }, status === 'revoked');
  const request = () =>
    run(async () => {
      const patient = parsePatientCode(patientId);
      if (!patient) throw new UserFacingError(t('invalidPatientId'));
      if (session?.role === 'doctor')
        await api.request('/api/doctor-patient-relations', 'POST', { patientId: patient });
      else
        await api.request('/caregivers', 'POST', {
          patientUserId: patient,
          caregiverUserId: session?.userId,
          relationType,
          status: 'pending',
          canReceiveAlerts: false,
        });
      setSent(true);
    });
  if (requestOnly)
    return (
      <Page>
        <Copy heading>{w('Add a patient', 'إضافة مريض')}</Copy>
        {sent ? (
          <>
            <Notice tone="success">
              {w(
                'Request sent. Waiting for the patient’s approval.',
                'تم إرسال الطلب. في انتظار موافقة المريض.',
              )}
            </Notice>
            <Copy>
              {w(
                'Their name, medicines and record stay private until they approve.',
                'اسم المريض وأدويته وسجله بيفضلوا خاصين لحد موافقته.',
              )}
            </Copy>
            <Button
              title={w('Back to patients', 'العودة للمرضى')}
              onPress={() => navigate?.('patients')}
            />
          </>
        ) : (
          <>
            {scanning ? (
              <PatientScanner
                onScanned={(id) => {
                  setPatient(id);
                  setScanned(true);
                  setScanning(false);
                  setManual(false);
                }}
                onCancel={() => setScanning(false)}
              />
            ) : (
              <>
                <Copy muted>
                  {w(
                    'Scan their sharing QR. They will approve your request.',
                    'امسح رمز المشاركة من موبايل المريض. بعدها هو يوافق على الطلب.',
                  )}
                </Copy>
                {scanned && (
                  <Notice tone="success">
                    {w(
                      'QR scanned. Send the request below.',
                      'تم مسح الرمز. أرسل طلب المشاركة من الزر التالي.',
                    )}
                  </Notice>
                )}
                <Button
                  icon="qr"
                  title={
                    scanned
                      ? w('Scan another patient', 'مسح رمز مريض آخر')
                      : w('Scan patient QR', 'مسح رمز المريض')
                  }
                  onPress={() => {
                    setScanned(false);
                    setPatient('');
                    setScanning(true);
                  }}
                  disabled={busy}
                />
                <Button
                  quiet
                  title={
                    manual
                      ? w('Hide manual entry', 'إخفاء الإدخال اليدوي')
                      : w('Enter an ID instead', 'إدخال المعرّف بدلًا من المسح')
                  }
                  expanded={manual}
                  onPress={() => setManual(!manual)}
                />
              </>
            )}
            {!scanning && (manual || scanned) && (
              <Card>
                {manual && (
                  <Field
                    label={w('Shared patient ID', 'معرّف المريض المُشارك')}
                    value={patientId}
                    onChangeText={(value) => {
                      setPatient(value);
                      setScanned(false);
                    }}
                    maxLength={128}
                    placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
                  />
                )}
                {session?.role === 'caregiver' && (
                  <>
                    <Copy bold>{w('Your relationship', 'صلة القرابة')}</Copy>
                    <Choices
                      options={['family', 'friend', 'caregiver']}
                      value={relationType}
                      onChange={setRelationType}
                      label={(value) =>
                        value === 'family'
                          ? w('Family', 'من العائلة')
                          : value === 'friend'
                            ? w('Friend', 'صديق')
                            : w('Caregiver', 'مرافق')
                      }
                    />
                  </>
                )}
                <Copy muted>
                  {session?.role === 'doctor'
                    ? w(
                        'You can read and prescribe only after the patient approves sharing.',
                        'تقدر تعرض السجل وتكتب روشتة بعد موافقة المريض على المشاركة.',
                      )
                    : w(
                        'Access is read-only. Unconfirmed-dose alerts start off and are controlled by the patient.',
                        'الصلاحية للقراءة فقط. تنبيهات الجرعات غير المؤكدة بتبدأ مقفولة والمريض بيتحكم فيها.',
                      )}
                </Copy>
                <Button
                  title={w('Send access request', 'إرسال طلب المشاركة')}
                  onPress={request}
                  disabled={busy || !patientId.trim()}
                />
              </Card>
            )}
          </>
        )}
      </Page>
    );
  return (
    <Page>
      <Copy heading>
        {relationId
          ? w('Doctor access request', 'طلب مشاركة من طبيب')
          : w('Doctors and family', 'الأطباء والعائلة')}
      </Copy>
      {relationId && (
        <Button
          secondary
          title={w('All sharing requests', 'كل طلبات المشاركة')}
          onPress={() => navigate?.('team')}
        />
      )}
      {session?.role === 'patient' && (
        <Button
          secondary
          icon="qr"
          title={w('My sharing QR', 'رمز المشاركة الخاص بي')}
          onPress={() => navigate?.('patient-code')}
        />
      )}
      {(clinical.loading || caregivers.loading || focused.loading) && <Busy />}
      {!!(clinical.error || caregivers.error || focused.error) && (
        <Empty
          title={t('connection')}
          action={t('tryAgain')}
          onPress={() => {
            clinical.reload();
            focused.reload();
            focused.reload();
            caregivers.reload();
          }}
        />
      )}
      {(relationId ? (focused.data ? [focused.data] : []) : clinical.data)?.map((item) => (
        <Card key={item.id}>
          <Copy bold>
            {session?.role === 'doctor'
              ? item.status === 'accepted'
                ? item.patientName
                : w('Patient request', 'طلب لمريض')
              : item.doctorName}
          </Copy>
          <StatusBadge
            status={item.status}
            label={
              item.status === 'pending'
                ? w('Awaiting approval', 'في انتظار الموافقة')
                : item.status === 'accepted'
                  ? w('Sharing active', 'المشاركة مفعّلة')
                  : item.status === 'rejected'
                    ? w('Request declined', 'الطلب مرفوض')
                    : w('Sharing ended', 'المشاركة متوقفة')
            }
          />
          {session?.role === 'patient' && item.status === 'pending' && (
            <>
              <Copy>
                {w(
                  'This doctor will be able to read your profile, prescriptions and dose records, and add prescriptions. They cannot confirm doses for you.',
                  'الطبيب يقدر يشوف بياناتك وروشتاتك وسجل جرعاتك ويضيف روشتات. ما يقدرش يؤكد تناول الجرعات بدلًا منك.',
                )}
              </Copy>
              <Button
                title={t('accept')}
                onPress={() => respond(item.id, 'accepted')}
                disabled={busy}
              />
              <Button
                secondary
                title={t('reject')}
                onPress={() => respond(item.id, 'rejected')}
                disabled={busy}
              />
            </>
          )}
          {session?.role === 'patient' && item.status === 'accepted' && (
            <Button
              danger
              title={w('Stop sharing', 'إيقاف المشاركة')}
              onPress={() => respond(item.id, 'revoked')}
              disabled={busy}
            />
          )}
        </Card>
      ))}
      <Paging page={clinical} />
      {caregivers.data?.map((item) => (
        <Card key={item.id}>
          <Copy bold>
            {session?.role === 'patient'
              ? item.caregiverName || w('Caregiver', 'مرافق')
              : item.status === 'accepted'
                ? item.patientName || w('Shared patient', 'مريض مشارك')
                : w('Patient request', 'طلب لمريض')}
          </Copy>
          <StatusBadge
            status={item.status}
            label={
              item.status === 'pending'
                ? w('Awaiting approval', 'في انتظار الموافقة')
                : item.status === 'accepted'
                  ? w('Sharing active', 'المشاركة مفعّلة')
                  : w('Sharing ended', 'المشاركة متوقفة')
            }
          />
          {session?.role === 'patient' && item.status === 'pending' && (
            <>
              <Copy>
                {w(
                  'This person can read your shared medicines and dose record after approval. They cannot change treatment or confirm your doses.',
                  'الشخص ده يقدر يشوف أدويتك وسجل جرعاتك بعد موافقتك. ما يقدرش يغيّر العلاج ولا يؤكد الجرعات.',
                )}
              </Copy>
              <Button
                title={t('accept')}
                onPress={() => caregiverRespond(item, 'accepted', false)}
                disabled={busy}
              />
              <Button
                secondary
                title={t('reject')}
                onPress={() => caregiverRespond(item, 'rejected', false)}
                disabled={busy}
              />
            </>
          )}
          {session?.role === 'patient' && item.status === 'accepted' && (
            <>
              <Copy bold>
                {w('Allow unconfirmed-dose alerts', 'السماح بتنبيهات الجرعات غير المؤكدة')}
              </Copy>
              <Copy muted>
                {w(
                  'Separate from record sharing. This is not emergency monitoring.',
                  'ده منفصل عن مشاركة السجل. مش متابعة للطوارئ.',
                )}
              </Copy>
              <Switch
                accessibilityLabel={t('alerts')}
                value={item.canReceiveAlerts}
                disabled={busy}
                onValueChange={(value) => caregiverRespond(item, 'accepted', value)}
              />
              <Button
                danger
                title={w('Stop sharing', 'إيقاف المشاركة')}
                onPress={() => caregiverRespond(item, 'revoked', false)}
                disabled={busy}
              />
            </>
          )}
          {session?.role === 'caregiver' && (
            <Button
              danger
              title={w('Remove connection', 'إزالة الاتصال')}
              disabled={busy}
              onPress={() =>
                change(async () => {
                  await api.request('/caregivers/' + item.id, 'DELETE');
                  caregivers.reload();
                }, true)
              }
            />
          )}
        </Card>
      ))}
      <Paging page={caregivers} />
      {clinical.data?.length === 0 && (caregivers.data?.length ?? 0) === 0 && (
        <Empty title={t('noRelations')} />
      )}
    </Page>
  );
}
