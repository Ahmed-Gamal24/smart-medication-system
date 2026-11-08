import React from 'react';
import { Linking } from 'react-native';
import { useApp } from '../AppContext';
import { Button, Card, Copy, MenuRow, Notice, Page, useAction, useWords } from '../components/ui';
import type { Navigate } from '../core/navigation';
export function HelpScreen({ navigate }: { navigate: Navigate }) {
  const { session } = useApp(),
    w = useWords(),
    { run } = useAction();
  return (
    <Page>
      <Copy heading>{w('Help', 'المساعدة')}</Copy>
      <Card>
        <Copy bold>{w('What does this app do?', 'التطبيق بيساعدك في إيه؟')}</Copy>
        <Copy>
          {w(
            'Keep medication instructions and reminders together, record doses, and share the record with people you approve.',
            'بيجمع تعليمات أدويتك وتذكيراتها، ويساعدك تسجّل جرعاتك وتشارك السجل مع الناس اللي توافق عليهم.',
          )}
        </Copy>
      </Card>
      {session?.role === 'patient' && (
        <>
          <MenuRow
            icon="plus"
            title={w('Add my existing medicine', 'إضافة دوائي الحالي')}
            onPress={() => navigate('personal')}
          />
          <MenuRow
            icon="people"
            title={w('Share with my doctor or family', 'المشاركة مع طبيبي أو عائلتي')}
            onPress={() => navigate('team')}
          />
        </>
      )}
      <Card>
        <Copy bold>{w('A confirmation is waiting to sync', 'في تأكيد منتظر الإرسال')}</Copy>
        <Copy>
          {w(
            'Open Today and choose Sync when online. A queued record is not shared until accepted. Do not take an extra dose because sending failed.',
            'افتح النهارده واضغط مزامنة وأنت متصل بالإنترنت. التأكيد مش بيتشارك لحد قبول السيرفر. ما تاخدش جرعة إضافية بسبب فشل الإرسال.',
          )}
        </Copy>
      </Card>
      <Card>
        <Copy bold>{w('Reminders while the app is closed', 'التذكيرات والتطبيق مقفول')}</Copy>
        <Copy>
          {w(
            'Enable reminders in Settings and allow the required system permissions. Saved schedules continue locally on supported devices. Open online after treatment changes to update the schedule. Android force-stop, disabled permissions or a powered-off phone can prevent reminders.',
            'فعّل التذكيرات من الإعدادات واسمح بالصلاحيات المطلوبة. الجداول المحفوظة بتستمر محليًا على الأجهزة المدعومة. افتح التطبيق بالإنترنت بعد تغيير العلاج لتحديث الجدول. إيقاف التطبيق إجباريًا أو إغلاق الموبايل أو منع الصلاحيات ممكن يمنع التذكير.',
          )}
        </Copy>
      </Card>
      <Notice tone="warning">
        {w(
          'The app does not choose treatment, prove that a dose was swallowed, or provide emergency monitoring. Contact your clinician for medicine instructions and your local emergency service for urgent help.',
          'التطبيق مش بيختار العلاج، ولا بيثبت إن الجرعة اتاخدت، ولا بيراقب الطوارئ. ارجع لطبيبك في تعليمات الدواء ولخدمة الطوارئ المحلية في الحالات العاجلة.',
        )}
      </Notice>
      {process.env.EXPO_PUBLIC_PRIVACY_URL && (
        <Button
          secondary
          title={w('Privacy policy', 'سياسة الخصوصية')}
          onPress={() => run(() => Linking.openURL(process.env.EXPO_PUBLIC_PRIVACY_URL!))}
        />
      )}
    </Page>
  );
}
