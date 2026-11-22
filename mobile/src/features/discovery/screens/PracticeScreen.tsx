import React, { useState } from 'react';
import { Alert } from 'react-native';
import { useApp } from '../../../AppContext';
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
} from '../../../components/ui';
import { useResource } from '../../../components/useResource';
import type { Navigate } from '../../../core/navigation';
import type { Practice } from '../types';
export function PracticeScreen({ navigate }: { navigate: Navigate }) {
  const { api, t, session } = useApp(),
    w = useWords(),
    { busy, run } = useAction();
  const practice = useResource<Practice>('/api/my-practice');
  const [editingBio, setEditingBio] = useState(false),
    [bio, setBio] = useState('');
  const visibility = () =>
    Alert.alert(
      practice.data?.visible
        ? w('Hide my public profile?', 'إخفاء ملفي من البحث؟')
        : w('Show my public profile?', 'إظهار ملفي للمرضى؟'),
      w(
        'Only published clinics, your name, specialty and professional bio are visible. Patient records remain private.',
        'ستظهر العيادات المنشورة واسمك وتخصصك والنبذة المهنية فقط. تظل ملفات المرضى خاصة.',
      ),
      [
        { text: t('cancel'), style: 'cancel' },
        {
          text: w('Confirm', 'تأكيد'),
          onPress: () =>
            run(async () => {
              await api.request('/api/my-practice/visibility', 'PUT', {
                visible: !practice.data?.visible,
              });
              practice.reload();
            }),
        },
      ],
    );
  return (
    <Page>
      <Copy heading>{w('My clinics', 'عياداتي')}</Copy>
      <Copy muted>
        {w(
          'Manage each branch and choose what patients can find.',
          'أضف فروعك وحدد ما يظهر للمرضى في البحث.',
        )}
      </Copy>
      {practice.loading && <Busy />}
      {!!practice.error && (
        <Empty title={t('connection')} action={t('tryAgain')} onPress={practice.reload} />
      )}
      {practice.data && (
        <>
          <Card>
            <Copy bold>
              {practice.data.visible
                ? w('Public profile is visible', 'ملفك ظاهر في البحث')
                : w('Public profile is hidden', 'ملفك مخفي من البحث')}
            </Copy>
            <Copy muted>
              {w(
                'A clinic must also be published to appear.',
                'العيادة نفسها لازم تكون منشورة عشان تظهر.',
              )}
            </Copy>
            <Button
              secondary
              disabled={busy}
              title={
                practice.data.visible
                  ? w('Hide from search', 'إخفاء من البحث')
                  : w('Show in search', 'إظهار في البحث')
              }
              onPress={visibility}
            />
          </Card>
          <Button
            secondary
            icon="person"
            title={w('Preview my public profile', 'معاينة ملفي العام')}
            onPress={() => navigate('doctor-public', { doctorId: session?.userId, preview: true })}
          />
          <Card>
            <Copy bold>{w('Professional introduction', 'نبذة مهنية')}</Copy>
            {editingBio ? (
              <>
                <Field
                  label={w('About your practice', 'عن عياداتك وخبرتك')}
                  value={bio}
                  multiline
                  maxLength={2000}
                  editable={!busy}
                  onChangeText={setBio}
                />
                <Button
                  title={w('Save introduction', 'حفظ النبذة')}
                  disabled={busy}
                  onPress={() =>
                    run(async () => {
                      await api.request('/api/my-practice/profile', 'PUT', { bio });
                      setEditingBio(false);
                      practice.reload();
                    })
                  }
                />
                <Button
                  quiet
                  title={t('cancel')}
                  disabled={busy}
                  onPress={() => setEditingBio(false)}
                />
              </>
            ) : (
              <>
                <Copy muted>
                  {practice.data.bio || w('No introduction added yet', 'لم تُضف نبذة بعد')}
                </Copy>
                <Button
                  secondary
                  title={w('Edit introduction', 'تعديل النبذة')}
                  onPress={() => {
                    setBio(practice.data?.bio ?? '');
                    setEditingBio(true);
                  }}
                />
              </>
            )}
          </Card>
          {!practice.data.clinics.length && (
            <Empty
              title={w('Add your first clinic', 'أضف عيادتك الأولى')}
              body={w(
                'Start with its address and visiting hours.',
                'ابدأ بعنوان العيادة ومواعيدها.',
              )}
            />
          )}
          {practice.data.clinics.map((clinic) => (
            <Card key={clinic.id}>
              <Copy bold>{clinic.name}</Copy>
              <Copy muted>
                {clinic.area} · {clinic.address}
              </Copy>
              <Copy>
                {clinic.published
                  ? w('Published', 'منشورة')
                  : w('Draft · hidden from patients', 'مسودة · مخفية من المرضى')}
              </Copy>
              <Button
                secondary
                title={w('Edit clinic', 'تعديل العيادة')}
                onPress={() => navigate('clinic-edit', { clinicId: clinic.id })}
              />
              <Button
                quiet
                danger
                title={w('Delete clinic', 'حذف العيادة')}
                disabled={busy}
                onPress={() =>
                  Alert.alert(w('Delete this clinic?', 'حذف العيادة؟'), clinic.name, [
                    { text: t('cancel'), style: 'cancel' },
                    {
                      text: w('Delete', 'حذف'),
                      style: 'destructive',
                      onPress: () =>
                        run(async () => {
                          await api.request(
                            '/api/my-practice/clinics/' +
                              clinic.id +
                              '?revision=' +
                              clinic.revision,
                            'DELETE',
                          );
                          practice.reload();
                        }),
                    },
                  ])
                }
              />
            </Card>
          ))}
          {practice.data.clinics.length < 20 && (
            <Button
              icon="plus"
              title={w('Add a clinic', 'إضافة عيادة')}
              onPress={() => navigate('clinic-edit')}
            />
          )}
          <Notice>
            {w(
              'Your approved specialty is managed through platform review. Showing a clinic does not create bookings.',
              'تخصصك المعتمد يخضع لمراجعة المنصة. نشر العيادة لا ينشئ حجوزات.',
            )}
          </Notice>
        </>
      )}
    </Page>
  );
}
