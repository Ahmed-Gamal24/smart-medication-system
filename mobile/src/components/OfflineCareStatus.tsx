import React from 'react';
import { useApp } from '../AppContext';
import { Button, Card, Copy, useAction, useWords } from './ui';
export function OfflineCareStatus() {
  const { session, offlineSavedAt, syncOfflineCare, language } = useApp(),
    w = useWords(),
    { busy, run } = useAction();
  if (session?.role !== 'patient') return null;
  return (
    <Card>
      <Copy bold>{w('Medicines without internet', 'أدويتك بدون إنترنت')}</Copy>
      <Copy>
        {offlineSavedAt
          ? w(
              'Your synchronized medicines and prescriptions are saved securely on this phone.',
              'نسخة أدويتك وروشتاتك المتزامنة محفوظة بأمان على الموبايل.',
            )
          : w(
              'Connect once to save your medicines and prescriptions on this phone.',
              'اتصل بالإنترنت مرة لحفظ أدويتك وروشتاتك على الموبايل.',
            )}
      </Copy>
      {offlineSavedAt && (
        <Copy muted>
          {w('Last synchronized: ', 'آخر مزامنة: ')}
          {new Date(offlineSavedAt).toLocaleString(language)}
        </Copy>
      )}
      <Copy muted>
        {w(
          'Enabled local medicine alarms continue without internet. New prescriptions or changes require a connection. Signing out removes the saved copy and alarms.',
          'منبهات الدواء المحلية المفعّلة مستمرة بدون إنترنت. الروشتات والتعديلات الجديدة تحتاج اتصالًا. تسجيل الخروج يمسح النسخة المحفوظة والمنبهات.',
        )}
      </Copy>
      <Button
        secondary
        title={w('Update saved copy', 'تحديث النسخة المحفوظة')}
        disabled={busy}
        onPress={() => run(syncOfflineCare)}
      />
    </Card>
  );
}
