import React, { useState } from 'react';
import { Modal, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useApp } from '../AppContext';
import { Button, Copy, Field, palette, useWords } from './ui';
import { referenceOption, type ReferenceOption } from '../reference/catalog';

/** Values can only come from the list; typing only narrows the displayed options. */
export function SelectionField({
  label,
  options,
  value,
  onChange,
  emptyLabel,
  disabled = false,
}: {
  label: string;
  options: ReferenceOption[];
  value: string;
  onChange: (value: string) => void;
  emptyLabel?: string;
  disabled?: boolean;
}) {
  const { language } = useApp(),
    w = useWords();
  const [open, setOpen] = useState(false),
    [query, setQuery] = useState('');
  const selected = referenceOption(options, value);
  const close = () => {
    setOpen(false);
    setQuery('');
  };
  const select = (code: string) => {
    onChange(code);
    close();
  };
  const filtered = options.filter((o) =>
    [o.ar, o.en, ...o.aliases].some((s) =>
      s.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()),
    ),
  );
  return (
    <>
      <Copy bold>{label}</Copy>
      <Button
        secondary
        expanded={open}
        icon="next"
        title={selected?.[language] || emptyLabel || w('Choose from the list', 'اختار من القائمة')}
        disabled={disabled}
        onPress={() => setOpen(true)}
      />
      <Modal visible={open} animationType="slide" onRequestClose={close}>
        <SafeAreaView style={{ flex: 1, backgroundColor: palette.paper }}>
          <View style={{ padding: 20, gap: 12 }}>
            <Copy heading>{label}</Copy>
            <Field
              label={w('Filter this list', 'بحث داخل القائمة')}
              value={query}
              onChangeText={setQuery}
              maxLength={100}
            />
            <Button quiet title={w('Close', 'إغلاق')} onPress={close} />
          </View>
          <ScrollView
            contentContainerStyle={{ padding: 20, paddingTop: 0, gap: 12 }}
            keyboardShouldPersistTaps="handled"
          >
            {emptyLabel && <Button secondary title={emptyLabel} onPress={() => select('')} />}
            {filtered.map((option) => (
              <Button
                key={option.code}
                title={option[language]}
                secondary={selected?.code !== option.code}
                onPress={() => select(option.code)}
              />
            ))}
            {!filtered.length && (
              <Copy muted>{w('No matching choices', 'لا توجد اختيارات مطابقة')}</Copy>
            )}
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </>
  );
}
