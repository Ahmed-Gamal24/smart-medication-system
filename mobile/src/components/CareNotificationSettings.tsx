import React, { useState } from 'react';
import { useApp } from '../AppContext';
import { enableCareNotifications } from '../platform/push';
import { Button, Card, Copy, Notice, useAction, useWords } from './ui';
export function CareNotificationSettings() {
  const { api, session } = useApp(),
    w = useWords(),
    { busy, run } = useAction();
  const [status, setStatus] = useState<'enabled' | 'unavailable' | 'denied' | null>(null);
  if (session?.role !== 'patient') return null;
  return (
    <Card>
      <Copy bold>{w('Doctor request notifications', 'إشعارات طلبات الأطباء')}</Copy>
      <Copy muted>
        {w(
          'Tap a phone notification to review the request. This never accepts sharing automatically and does not change your medicine alarms.',
          'اضغط على إشعار الموبايل لمراجعة الطلب. مشاركة سجلك لن تُقبل تلقائيًا، وإعدادات منبهات الدواء تظل مستقلة.',
        )}
      </Copy>
      <Button
        secondary
        title={w('Enable request notifications', 'تفعيل إشعارات الطلبات')}
        disabled={busy}
        onPress={() => run(async () => setStatus(await enableCareNotifications(api)))}
      />
      {status && (
        <Notice tone={status === 'enabled' ? 'success' : 'warning'}>
          {status === 'enabled'
            ? w(
                'Request notifications enabled on this phone.',
                'تم تفعيل إشعارات الطلبات على الموبايل.',
              )
            : status === 'denied'
              ? w(
                  'Allow notifications in phone settings, then try again.',
                  'اسمح بإشعارات التطبيق من إعدادات الهاتف ثم أعد المحاولة.',
                )
              : w(
                  'Phone push delivery is not configured in this app/server yet. Requests remain available inside the app; the operator must configure Expo/FCM delivery.',
                  'الإشعارات الخارجية لم تُجهز في نسخة التطبيق أو السيرفر بعد. الطلبات متاحة داخل التطبيق؛ يلزم تجهيز خدمة Expo/FCM لإرسالها والهاتف مغلق.',
                )}
        </Notice>
      )}
    </Card>
  );
}
