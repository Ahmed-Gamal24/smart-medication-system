import React from 'react';
import { useApp } from '../AppContext';
import { Card, Copy, palette, useWords } from './ui';
export function OfflineNotice({ savedAt }: { savedAt?: string | null }) {
  const { language } = useApp(),
    w = useWords();
  return (
    <Card style={{ backgroundColor: palette.warningSoft, borderWidth: 0 }}>
      <Copy bold>{w('Saved on this phone', 'نسخة محفوظة على الموبايل')}</Copy>
      <Copy>
        {w(
          'You can read your saved medicines and prescriptions without internet. Changes made elsewhere appear after reconnecting.',
          'تقدر تقرأ أدويتك وروشتاتك المحفوظة بدون إنترنت. أي تعديل من جهاز آخر هيظهر بعد رجوع الاتصال.',
        )}
      </Copy>
      {savedAt && (
        <Copy muted>
          {w('Last synchronized: ', 'آخر مزامنة: ')}
          {new Date(savedAt).toLocaleString(language)}
        </Copy>
      )}
    </Card>
  );
}
