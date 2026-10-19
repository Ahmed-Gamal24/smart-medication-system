import React, { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import { useApp } from '../AppContext';

export const palette = {
  ink: '#183c38',
  muted: '#657b75',
  accent: '#187363',
  paper: '#f4f5ef',
  white: '#ffffff',
  line: '#dce5de',
  warning: '#976322',
  soft: '#e8f1e8',
  danger: '#9b3a32',
};
export const styles = StyleSheet.create({
  page: { padding: 24, paddingBottom: 40, gap: 18 },
  heading: { fontSize: 30, fontWeight: '700', color: palette.ink, letterSpacing: -0.8 },
  title: { fontSize: 20, fontWeight: '700', color: palette.ink },
  body: { fontSize: 16, lineHeight: 24, color: palette.ink },
  muted: { fontSize: 14, lineHeight: 21, color: palette.muted },
  card: {
    backgroundColor: palette.white,
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: 20,
    padding: 20,
    gap: 12,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap' },
  button: {
    backgroundColor: palette.accent,
    borderRadius: 14,
    paddingHorizontal: 18,
    paddingVertical: 14,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: { color: 'white', fontWeight: '600', fontSize: 16 },
  secondary: { backgroundColor: palette.soft },
  input: {
    borderWidth: 1,
    borderColor: '#bccdc2',
    borderRadius: 12,
    padding: 14,
    fontSize: 16,
    color: palette.ink,
    backgroundColor: '#fff',
    minHeight: 50,
  },
  label: { fontSize: 14, fontWeight: '600', color: palette.ink, marginBottom: 7 },
  badge: {
    backgroundColor: palette.soft,
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
  },
  badgeText: { fontSize: 12, fontWeight: '700', color: palette.accent },
  empty: { padding: 28, alignItems: 'center', gap: 10 },
  divider: { height: 1, backgroundColor: palette.line, marginVertical: 8 },
  error: { fontSize: 14, color: palette.danger },
});
export function Copy({
  children,
  muted = false,
  heading = false,
}: {
  children: React.ReactNode;
  muted?: boolean;
  heading?: boolean;
}) {
  const { language } = useApp();
  return (
    <Text
      style={[
        heading ? styles.heading : muted ? styles.muted : styles.body,
        {
          textAlign: language === 'ar' ? 'right' : 'left',
          writingDirection: language === 'ar' ? 'rtl' : 'ltr',
        },
      ]}
    >
      {children}
    </Text>
  );
}
export function Page({ children }: { children: React.ReactNode }) {
  const { language } = useApp();
  return (
    <ScrollView
      contentContainerStyle={[styles.page, { direction: language === 'ar' ? 'rtl' : 'ltr' }]}
      keyboardShouldPersistTaps="handled"
    >
      {children}
    </ScrollView>
  );
}
export function Card({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  return <View style={[styles.card, style]}>{children}</View>;
}
export function Button({
  title,
  onPress,
  secondary = false,
  disabled = false,
  expanded,
}: {
  title: string;
  onPress: () => void | Promise<void>;
  secondary?: boolean;
  disabled?: boolean;
  expanded?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled, expanded }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        secondary && styles.secondary,
        { opacity: disabled ? 0.45 : pressed ? 0.75 : 1 },
      ]}
    >
      <Text style={[styles.buttonText, secondary && { color: palette.accent }]}>{title}</Text>
    </Pressable>
  );
}
export function Field({ label, ...props }: TextInputProps & { label: string }) {
  const { language } = useApp();
  return (
    <View>
      <Text style={[styles.label, { textAlign: language === 'ar' ? 'right' : 'left' }]}>
        {label}
      </Text>
      <TextInput
        accessibilityLabel={label}
        autoCorrect={false}
        autoCapitalize="none"
        placeholderTextColor={palette.muted}
        {...props}
        style={[styles.input, { textAlign: language === 'ar' ? 'right' : 'left' }, props.style]}
      />
    </View>
  );
}
export function Busy() {
  const { t } = useApp();
  return (
    <ActivityIndicator accessibilityLabel={t('loading')} size="large" color={palette.accent} />
  );
}

export function Choices<T extends string>({
  options,
  value,
  onChange,
  label,
  disabled = false,
}: {
  options: readonly T[];
  value: T;
  onChange: (value: T) => void;
  label: (value: T) => string;
  disabled?: boolean;
}) {
  const { language } = useApp();
  return (
    <View style={[styles.row, language === 'ar' && { flexDirection: 'row-reverse' }]}>
      {options.map((option) => (
        <Pressable
          key={option}
          accessibilityRole="radio"
          accessibilityLabel={label(option)}
          accessibilityState={{ selected: option === value, disabled }}
          disabled={disabled}
          onPress={() => onChange(option)}
          style={[
            styles.button,
            option !== value && styles.secondary,
            { opacity: disabled ? 0.45 : 1 },
          ]}
        >
          <Text style={[styles.buttonText, option !== value && { color: palette.accent }]}>
            {label(option)}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}
export function useAction() {
  const { report } = useApp();
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const run = async (action: () => Promise<void>) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    try {
      await action();
    } catch (error) {
      report(error);
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };
  return { busy, run };
}
