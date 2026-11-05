import React from 'react';
import { View } from 'react-native';
import { useApp } from '../AppContext';
import { Button, Card, Choices, Copy, Field, Row, useWords } from './ui';
import { CalendarField } from './CalendarField';
import { legacyAsNeededTime } from '../core/treatment';
import type { DraftMedication, DraftSchedule } from '../core/treatment';
export function MedicationEditor({
  value,
  onChange,
  disabled = false,
}: {
  value: DraftMedication;
  onChange: (value: DraftMedication) => void;
  disabled?: boolean;
}) {
  const { t, language } = useApp(),
    w = useWords();
  const patch = (change: Partial<DraftMedication>) => onChange({ ...value, ...change });
  const weekdays =
    language === 'ar'
      ? ['الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت', 'الأحد']
      : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  return (
    <Card>
      <Field
        label={t('drugName')}
        value={value.drugName}
        onChangeText={(drugName) => patch({ drugName })}
        editable={!disabled}
        maxLength={255}
      />
      <Field
        label={w('Dose as prescribed', 'الجرعة حسب التعليمات')}
        value={value.dosage}
        onChangeText={(dosage) => patch({ dosage })}
        hint={w(
          'For example, 1 tablet. Copy your existing instructions.',
          'مثال: قرص واحد. انقل تعليمات الدواء الموجودة عندك.',
        )}
        editable={!disabled}
        maxLength={255}
      />
      <Field
        label={t('instructions')}
        value={value.instructions}
        onChangeText={(instructions) => patch({ instructions })}
        editable={!disabled}
        multiline
        maxLength={4000}
      />
      <Copy bold>{w('When is this medicine taken?', 'مواعيد جرعات الدواء')}</Copy>
      {value.schedules.map((slot, index) => {
        const update = (change: Partial<DraftSchedule>) =>
          patch({
            schedules: value.schedules.map((s, i) => (i === index ? { ...s, ...change } : s)),
          });
        return (
          <View key={index} style={{ gap: 14 }}>
            {index > 0 && (
              <Copy bold>
                {w('Additional time or pattern', 'موعد أو نمط إضافي')} {index + 1}
              </Copy>
            )}
            <Choices
              options={['daily', 'specific_days', 'as_needed'] as const}
              value={slot.frequency}
              onChange={(frequency) =>
                update({
                  frequency,
                  days: [],
                  ...(frequency === 'as_needed'
                    ? { time: legacyAsNeededTime(value.schedules, index) }
                    : {}),
                })
              }
              label={(frequency) => t(frequency)}
              disabled={disabled}
            />
            {slot.frequency !== 'as_needed' ? (
              <CalendarField
                mode="time"
                label={w('Dose time', 'ميعاد الجرعة')}
                value={slot.time}
                onChange={(time) => update({ time })}
                disabled={disabled}
              />
            ) : (
              <Copy muted>
                {w(
                  'No timed reminder. Follow the recorded instructions for taking this medicine.',
                  'بدون تذكير بوقت محدد. اتبع التعليمات المسجّلة لتناول الدواء.',
                )}
              </Copy>
            )}
            {slot.frequency === 'specific_days' && (
              <Row>
                {weekdays.map((day, i) => (
                  <Button
                    key={day}
                    secondary={!slot.days.includes(i + 1)}
                    title={day}
                    disabled={disabled}
                    onPress={() =>
                      update({
                        days: slot.days.includes(i + 1)
                          ? slot.days.filter((d) => d !== i + 1)
                          : [...slot.days, i + 1],
                      })
                    }
                  />
                ))}
              </Row>
            )}
            {value.schedules.length > 1 && (
              <Button
                quiet
                danger
                title={w('Remove this time', 'حذف الموعد ده')}
                onPress={() => patch({ schedules: value.schedules.filter((_, i) => i !== index) })}
                disabled={disabled}
              />
            )}
          </View>
        );
      })}
      {value.schedules.length < 6 && (
        <Button
          secondary
          icon="plus"
          title={w('Add another time', 'إضافة موعد آخر')}
          disabled={disabled}
          onPress={() =>
            patch({ schedules: [...value.schedules, { time: '', frequency: 'daily', days: [] }] })
          }
        />
      )}
      <Field
        label={w('Number of days (optional)', 'عدد أيام العلاج (اختياري)')}
        value={value.totalDays}
        onChangeText={(totalDays) => patch({ totalDays })}
        keyboardType="number-pad"
        editable={!disabled}
        maxLength={4}
      />
    </Card>
  );
}
