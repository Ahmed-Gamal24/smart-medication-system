import React, { useState } from 'react';
import { Modal, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, Copy, Field, palette, useWords } from '../../../components/ui';
export function SpecialtyPicker({
  options,
  value,
  onChange,
}: {
  options: string[];
  value: string;
  onChange: (value: string) => void;
}) {
  const w = useWords(),
    [open, setOpen] = useState(false),
    [query, setQuery] = useState('');
  const select = (next: string) => {
    onChange(next);
    setOpen(false);
    setQuery('');
  };
  return (
    <>
      <Copy bold>{w('Specialty', 'التخصص')}</Copy>
      <Button
        secondary
        title={value || w('All specialties', 'كل التخصصات')}
        onPress={() => setOpen(true)}
      />
      <Modal visible={open} animationType="slide" onRequestClose={() => setOpen(false)}>
        <SafeAreaView style={{ flex: 1, backgroundColor: palette.paper }}>
          <ScrollView
            contentContainerStyle={{ padding: 20, gap: 14 }}
            keyboardShouldPersistTaps="handled"
          >
            <Copy heading>{w('Choose a specialty', 'اختار التخصص')}</Copy>
            <Field
              label={w('Search specialties', 'ابحث عن تخصص')}
              value={query}
              onChangeText={setQuery}
            />
            <Button
              secondary
              title={w('All specialties', 'كل التخصصات')}
              onPress={() => select('')}
            />
            {options
              .filter((option) => option.toLocaleLowerCase().includes(query.toLocaleLowerCase()))
              .map((option) => (
                <Button
                  key={option}
                  secondary={value !== option}
                  title={option}
                  onPress={() => select(option)}
                />
              ))}
            <View>
              <Button quiet title={w('Close', 'إغلاق')} onPress={() => setOpen(false)} />
            </View>
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </>
  );
}
