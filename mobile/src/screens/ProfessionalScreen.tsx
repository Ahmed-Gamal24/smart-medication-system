import { SelectionField } from '../components/SelectionField';
import { SPECIALTIES, referenceOption, specialtyLabel } from '../reference/catalog';
import React, { useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';
import { useApp } from '../AppContext';
import { ApiError, UserFacingError } from '../core/client';
import type { Navigate } from '../core/navigation';
import { clearReminders } from '../platform/reminders';
import { useResource } from '../components/useResource';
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

type Application = {
  id: string;
  status: 'pending' | 'approved' | 'rejected';
  licenseNumber: string;
  specialty: string;
  hospitalName?: string;
  bio?: string;
  reviewReason?: string;
  revision: number;
};

export function ProfessionalScreen({ navigate }: { navigate: Navigate }) {
  const { api, session, user, reloadUser, t, language } = useApp(),
    w = useWords();
  const { busy, run } = useAction();
  const verified = user?.emailVerified ?? session?.emailVerified;
  const application = useResource<Application>(verified ? '/api/doctor-applications/me' : null);
  const [license, setLicense] = useState(''),
    [specialty, setSpecialty] = useState(''),
    [hospital, setHospital] = useState(''),
    [bio, setBio] = useState(''),
    [editing, setEditing] = useState(false);
  const hydrated = useRef('');
  useEffect(() => {
    const data = application.data;
    if (!data || hydrated.current === data.id + ':' + data.revision) return;
    hydrated.current = data.id + ':' + data.revision;
    setLicense(data.licenseNumber === 'verification-required' ? '' : data.licenseNumber);
    setSpecialty(referenceOption(SPECIALTIES, data.specialty)?.code ?? '');
    setHospital(data.hospitalName ?? '');
    setBio(data.bio ?? '');
  }, [application.data]);
  const missing = application.error instanceof ApiError && application.error.status === 404;
  const canApply = !!session && ['doctor_pending', 'patient', 'caregiver'].includes(session.role);
  const data = application.data;
  const send = () =>
    run(async () => {
      if (!license.trim() || !referenceOption(SPECIALTIES, specialty))
        throw new UserFacingError(t('completeFields'));
      const epoch = api.epoch(),
        converting = session?.role !== 'doctor_pending';
      await api.request('/api/doctor-applications', 'POST', {
        licenseNumber: license.trim(),
        specialty: specialty.trim(),
        hospitalName: hospital.trim() || null,
        bio: bio.trim() || null,
      });
      if (converting) {
        try {
          await clearReminders();
        } finally {
          await api.clear(epoch);
        }
        Alert.alert(
          t('done'),
          w(
            'Application sent. Sign in again to follow its status.',
            'تم إرسال الطلب. سجّل الدخول من جديد لمتابعة حالته.',
          ),
        );
      } else {
        setEditing(false);
        application.reload();
      }
    });
  return (
    <Page>
      <Copy heading>{w('Doctor account', 'حساب الطبيب')}</Copy>
      <Copy muted>
        {w(
          'Verify your email, send your details, then follow the review here.',
          'أكّد بريدك، أرسل بياناتك، وتابع المراجعة من هنا.',
        )}
      </Copy>
      {!verified ? (
        <Card>
          <Copy bold>{w('1. Verify your email', '١. تأكيد البريد الإلكتروني')}</Copy>
          <Copy>
            {w(
              'Open the verification email before sending your professional details.',
              'افتح رسالة تأكيد البريد قبل إرسال بياناتك المهنية.',
            )}
          </Copy>
          <Copy selectable>{user?.email}</Copy>
          <Button
            title={w('I verified my email', 'أكّدت بريدي الإلكتروني')}
            disabled={busy}
            onPress={() => run(reloadUser)}
          />
          <Button
            secondary
            title={t('resend')}
            disabled={busy || !user}
            onPress={() =>
              run(async () => {
                if (!user) return;
                await api.publicRequest('/auth/request-verification', { email: user.email });
                Alert.alert(t('done'), t('genericEmail'));
              })
            }
          />
        </Card>
      ) : application.loading ? (
        <Busy />
      ) : application.error && !missing ? (
        <Empty title={t('connection')} action={t('tryAgain')} onPress={application.reload} />
      ) : (
        <>
          {data && (
            <Card>
              <Notice
                tone={
                  data.status === 'approved'
                    ? 'success'
                    : data.status === 'rejected'
                      ? 'warning'
                      : 'blue'
                }
              >
                {data.status === 'approved'
                  ? w('Your doctor account is approved', 'تم اعتماد حساب الطبيب')
                  : data.status === 'rejected'
                    ? w('Your details need an update', 'طلبك يحتاج تعديلًا')
                    : w(
                        'Application received — awaiting review',
                        'تم استلام طلبك — في انتظار المراجعة',
                      )}
              </Notice>
              <Copy>{w('Specialty: ', 'التخصص: ') + specialtyLabel(data.specialty, language)}</Copy>
              <Copy>{w('Licence number: ', 'رقم الترخيص: ') + data.licenseNumber}</Copy>
              {data.reviewReason && <Copy>{data.reviewReason}</Copy>}
              <Copy muted>
                {data.status === 'approved'
                  ? w(
                      'Patient consent is required before viewing a record or prescribing.',
                      'تحتاج موافقة المريض قبل عرض سجله أو كتابة روشتة.',
                    )
                  : data.status === 'rejected'
                    ? w(
                        'Read the review reason, correct your details, then send them again.',
                        'اقرأ سبب المراجعة، صحّح بياناتك، وأرسل الطلب مرة أخرى.',
                      )
                    : w(
                        'Clinical access starts after administrator approval. You may be asked to sign in again after review.',
                        'صلاحيات الطبيب تبدأ بعد موافقة المسؤول. قد يُطلب منك تسجيل الدخول من جديد بعد المراجعة.',
                      )}
              </Copy>
              <Button
                secondary
                title={w('Check application status', 'التحقق من حالة الطلب')}
                disabled={busy}
                onPress={() => application.reload()}
              />
              {canApply && !editing && (
                <Button
                  secondary
                  title={
                    data.status === 'rejected'
                      ? w('Correct and resend', 'تصحيح البيانات وإعادة الإرسال')
                      : w('Edit details', 'تعديل البيانات')
                  }
                  onPress={() => setEditing(true)}
                />
              )}
            </Card>
          )}
          {canApply && (missing || editing) && (
            <Card>
              <Copy bold>{w('2. Your professional details', '٢. بياناتك المهنية')}</Copy>
              {session?.role !== 'doctor_pending' && <Copy muted>{t('doctorBody')}</Copy>}
              <Field
                label={t('license')}
                value={license}
                onChangeText={setLicense}
                maxLength={255}
              />
              <SelectionField
                label={t('specialty')}
                options={SPECIALTIES}
                value={specialty}
                onChange={setSpecialty}
                disabled={busy}
              />
              <Field
                label={t('hospital')}
                value={hospital}
                onChangeText={setHospital}
                maxLength={255}
              />
              <Field
                label={t('professionalBio')}
                value={bio}
                onChangeText={setBio}
                multiline
                maxLength={10000}
              />
              <Copy muted>
                {w(
                  'An administrator reviews these details before clinical access is enabled.',
                  'المسؤول يراجع البيانات قبل تفعيل صلاحيات الطبيب.',
                )}
              </Copy>
              <Button
                title={busy ? t('loading') : w('Send for review', 'إرسال الطلب للمراجعة')}
                onPress={send}
                disabled={busy || !license.trim() || !referenceOption(SPECIALTIES, specialty)}
              />
              {editing && (
                <Button
                  quiet
                  title={t('cancel')}
                  disabled={busy}
                  onPress={() => setEditing(false)}
                />
              )}
            </Card>
          )}
          {missing && !canApply && (
            <Copy>
              {w(
                'No professional application is available for this account.',
                'لا يوجد طلب حساب مهني لهذا الحساب.',
              )}
            </Copy>
          )}
        </>
      )}
      <Button
        quiet
        title={w('Account settings', 'إعدادات الحساب')}
        onPress={() => navigate('settings')}
      />
    </Page>
  );
}
