import React, { useEffect, useState } from 'react';
import { Modal, Platform, View } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useApp } from '../AppContext';
import { displayDate, validDate } from '../core/dates';
import { clockTime12, clockTime24, displayTime, type DayPeriod } from '../core/time';
import { Button, Card, Choices, Copy, Field, palette, useWords } from './ui';

function WebTimeField({
  label,
  value,
  onChange,
  disabled,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
}) {
  const w = useWords();
  const [time, setTime] = useState(() => clockTime12(value)?.time ?? '');
  const [period, setPeriod] = useState<DayPeriod>(() => clockTime12(value)?.period ?? 'am');
  useEffect(() => {
    const clock = clockTime12(value);
    if (clock) {
      setTime(clock.time);
      setPeriod(clock.period);
    }
  }, [value]);
  return (
    <View style={{ gap: 8 }}>
      <Field
        label={label}
        value={time}
        onChangeText={(text) => {
          setTime(text);
          onChange(clockTime24(text, period) ?? '');
        }}
        editable={!disabled}
        placeholder="8:30"
        maxLength={5}
        hint={w(
          'Enter an hour from 1 to 12, then choose AM or PM.',
          'اكتب الساعة من 1 إلى 12 والدقائق، واختار صباحًا أو مساءً.',
        )}
      />
      <Choices
        options={['am', 'pm'] as const}
        value={period}
        label={(option) => (option === 'am' ? w('AM', 'صباحًا') : w('PM', 'مساءً'))}
        onChange={(next) => {
          setPeriod(next);
          onChange(clockTime24(time, next) ?? '');
        }}
        disabled={disabled}
      />
    </View>
  );
}

export function CalendarField({
  label,
  value,
  onChange,
  mode = 'date',
  optional = false,
  disabled = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  mode?: 'date' | 'time';
  optional?: boolean;
  disabled?: boolean;
}) {
  const { language } = useApp(),
    w = useWords(),
    [open, setOpen] = useState(false);
  const initial = new Date();
  if (mode === 'date' && validDate(value)) {
    const [year, month, day] = value.split('-').map(Number);
    initial.setFullYear(year, month - 1, day);
    initial.setHours(12, 0, 0, 0);
  }
  if (mode === 'time' && clockTime12(value)) {
    const [hour, minute] = value.split(':').map(Number);
    initial.setHours(hour, minute, 0, 0);
  }
  const selected = (date: Date) => {
    const pad = (n: number) => String(n).padStart(2, '0');
    onChange(
      mode === 'time'
        ? `${pad(date.getHours())}:${pad(date.getMinutes())}`
        : `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`,
    );
  };
  if (Platform.OS === 'web' && mode === 'time')
    return <WebTimeField label={label} value={value} onChange={onChange} disabled={disabled} />;
  if (Platform.OS === 'web')
    return (
      <Field
        label={label}
        value={value}
        onChangeText={onChange}
        editable={!disabled}
        placeholder="YYYY-MM-DD"
      />
    );
  const picker = (
    <DateTimePicker
      value={initial}
      mode={mode}
      display={Platform.OS === 'ios' ? 'spinner' : 'default'}
      is24Hour={false}
      // iOS follows the locale for its hour cycle. Force a locale with an AM/PM spinner.
      locale={mode === 'time' && Platform.OS === 'ios' ? 'en-US' : undefined}
      onChange={(event, date) => {
        if (Platform.OS === 'android') setOpen(false);
        if (event.type === 'set' && date) selected(date);
      }}
      onDismiss={() => setOpen(false)}
    />
  );
  return (
    <View style={{ gap: 8 }}>
      <Copy bold style={{ fontSize: 16 }}>
        {label}
      </Copy>
      <Button
        secondary
        icon={mode === 'date' ? 'today' : 'clock'}
        title={
          value
            ? mode === 'date' && validDate(value)
              ? displayDate(value, language)
              : mode === 'time'
                ? displayTime(value, language)
                : value
            : w(
                mode === 'date' ? 'Choose date' : 'Choose time',
                mode === 'date' ? 'اختار التاريخ' : 'اختار الساعة',
              )
        }
        disabled={disabled}
        onPress={() => setOpen(true)}
      />
      {optional && value && (
        <Button
          quiet
          title={w('Clear end date', 'إلغاء تاريخ النهاية')}
          onPress={() => onChange('')}
          disabled={disabled}
        />
      )}
      {open &&
        (Platform.OS === 'ios' ? (
          <Modal transparent animationType="slide" visible onRequestClose={() => setOpen(false)}>
            <View
              style={{
                flex: 1,
                justifyContent: 'center',
                padding: 22,
                backgroundColor: '#172c4870',
              }}
            >
              <Card style={{ backgroundColor: palette.white }}>
                <Copy bold>{label}</Copy>
                {picker}
                <Button title={w('Done', 'تم')} onPress={() => setOpen(false)} />
              </Card>
            </View>
          </Modal>
        ) : (
          picker
        ))}
    </View>
  );
}
