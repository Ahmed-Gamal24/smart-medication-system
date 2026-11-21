import React from 'react';
import { View, useWindowDimensions } from 'react-native';
import { useApp } from '../AppContext';
import { Icon } from '../design/icons';
import { displayTime } from '../core/time';
import type { Treatment } from '../core/types';
import { Copy, palette, useWords } from './ui';

/** Explicit label/value pairs remain readable in RTL, narrow screens and large text. */
export function DetailRow({ label, value }: { label: string; value: React.ReactNode }) {
  const { language } = useApp(),
    { width, fontScale } = useWindowDimensions();
  const stacked = width < 360 || fontScale > 1.2;
  return (
    <View
      style={{
        flexDirection: stacked ? 'column' : language === 'ar' ? 'row-reverse' : 'row',
        gap: stacked ? 3 : 12,
        paddingVertical: 7,
        alignItems: 'stretch',
      }}
    >
      <Copy muted style={stacked ? undefined : { width: '31%' }}>
        {label}:
      </Copy>
      <View style={stacked ? undefined : { flex: 1 }}>
        <Copy bold>{value}</Copy>
      </View>
    </View>
  );
}
export function MedicineSummary({
  drug,
  source,
  showInstructions = false,
  compact = false,
}: {
  drug: Treatment['medications'][number];
  source?: { label: string; value: string };
  showInstructions?: boolean;
  compact?: boolean;
}) {
  const { language, t } = useApp(),
    w = useWords();
  const weekdays =
    language === 'ar'
      ? ['الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت', 'الأحد']
      : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const times = drug.schedules
    .map((slot) =>
      slot.frequency === 'as_needed'
        ? t('as_needed')
        : displayTime(slot.time, language) +
          ' · ' +
          t(slot.frequency) +
          (slot.days.length
            ? ' · ' + slot.days.map((d) => weekdays[d - 1]).join(language === 'ar' ? '، ' : ', ')
            : ''),
    )
    .join('\n');
  return (
    <View style={{ gap: 6 }}>
      <View
        style={{
          flexDirection: language === 'ar' ? 'row-reverse' : 'row',
          gap: 12,
          alignItems: 'center',
        }}
      >
        <View style={{ backgroundColor: palette.soft, padding: 12, borderRadius: 16 }}>
          <Icon name="pill" size={24} />
        </View>
        <View style={{ flex: 1, gap: 3 }}>
          <Copy muted>{w('Medicine name', 'اسم الدواء')}</Copy>
          <Copy bold style={{ fontSize: 22, color: palette.accent }}>
            {drug.drugName}
          </Copy>
        </View>
      </View>
      <View style={{ height: 1, backgroundColor: palette.line, marginVertical: 4 }} />
      <DetailRow label={w('Dosage', 'الجرعة')} value={drug.dosage} />
      {!compact && (
        <DetailRow
          label={w('Dose times', 'مواعيد الجرعات')}
          value={times || w('No fixed times', 'لا توجد مواعيد محددة')}
        />
      )}
      {source && <DetailRow label={source.label} value={source.value} />}
      {showInstructions && (
        <DetailRow
          label={w('Instructions', 'التعليمات')}
          value={
            drug.instructions ||
            w('No additional instructions recorded.', 'لا توجد تعليمات إضافية مسجّلة.')
          }
        />
      )}
    </View>
  );
}
