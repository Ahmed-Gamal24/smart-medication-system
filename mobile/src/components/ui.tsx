import React, { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
  type ViewStyle,
  type TextStyle,
  type StyleProp,
  type ScrollViewProps,
  type ScrollViewInstance,
} from 'react-native';
import { useApp } from '../AppContext';
import { Icon, type IconName } from '../design/icons';

export const palette = {
  ink: '#172c48',
  muted: '#58677b',
  accent: '#225bd1',
  paper: '#f6f7fb',
  white: '#ffffff',
  line: '#dce3ed',
  warning: '#785219',
  soft: '#edf2fd',
  danger: '#aa343e',
  success: '#216849',
  successSoft: '#ebf5ee',
  warningSoft: '#fbf4e6',
};
export const font = (language: 'ar' | 'en', bold = false) =>
  language === 'ar' ? (bold ? 'SMArabicBold' : 'SMArabic') : bold ? 'SMLatinBold' : 'SMLatin';
export const styles = StyleSheet.create({
  page: { padding: 22, paddingBottom: 36, gap: 20, flexGrow: 1 },
  heading: { fontSize: 28, color: palette.ink },
  title: { fontSize: 21, color: palette.ink },
  body: { fontSize: 18, color: palette.ink },
  muted: { fontSize: 16, color: palette.muted },
  card: {
    backgroundColor: palette.white,
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: 22,
    padding: 20,
    gap: 12,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap' },
  button: {
    backgroundColor: palette.accent,
    borderRadius: 16,
    paddingHorizontal: 18,
    paddingVertical: 16,
    minHeight: 60,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: { color: 'white', fontSize: 18, textAlign: 'center', flexShrink: 1 },
  secondary: { backgroundColor: palette.soft },
  input: {
    borderWidth: 1,
    borderColor: '#b9c7da',
    borderRadius: 14,
    padding: 16,
    fontSize: 18,
    color: palette.ink,
    backgroundColor: '#fff',
    minHeight: 60,
  },
  label: { fontSize: 16, color: palette.ink, marginBottom: 8 },
  empty: { padding: 28, alignItems: 'center', gap: 12 },
  divider: { height: 1, backgroundColor: palette.line, marginVertical: 8 },
  error: { fontSize: 16, color: palette.danger },
  badge: {
    backgroundColor: palette.soft,
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
  },
  badgeText: { fontSize: 15, color: palette.accent },
});
export function useWords() {
  const { language } = useApp();
  return (en: string, ar: string) => (language === 'ar' ? ar : en);
}
export function Copy({
  children,
  muted = false,
  heading = false,
  bold = false,
  style,
  selectable = false,
}: {
  children: React.ReactNode;
  muted?: boolean;
  heading?: boolean;
  bold?: boolean;
  style?: StyleProp<TextStyle>;
  selectable?: boolean;
}) {
  const { language } = useApp();
  return (
    <Text
      selectable={selectable}
      accessibilityRole={heading ? 'header' : undefined}
      style={[
        heading ? styles.heading : muted ? styles.muted : styles.body,
        {
          fontFamily: font(
            typeof children === 'string' &&
              /[a-z]/i.test(children) &&
              !/[\u0600-\u06ff]/.test(children)
              ? 'en'
              : language,
            bold || heading,
          ),
          textAlign: language === 'ar' ? 'right' : 'left',
          writingDirection:
            typeof children === 'string' &&
            /[a-z]/i.test(children) &&
            !/[\u0600-\u06ff]/.test(children)
              ? 'ltr'
              : language === 'ar'
                ? 'rtl'
                : 'ltr',
        },
        Platform.OS === 'web' && {
          fontFamily: `${font(typeof children === 'string' && /[a-z]/i.test(children) && !/[\u0600-\u06ff]/.test(children) ? 'en' : language, bold || heading)}, SMLatin, sans-serif`,
        },
        style,
      ]}
    >
      {children}
    </Text>
  );
}
export function Page({
  children,
  scrollRef,
  ...props
}: ScrollViewProps & { scrollRef?: React.Ref<ScrollViewInstance> }) {
  return (
    <ScrollView
      ref={scrollRef}
      {...props}
      contentContainerStyle={[styles.page, props.contentContainerStyle]}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
    >
      {children}
    </ScrollView>
  );
}
export function Card({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return <View style={[styles.card, style]}>{children}</View>;
}
export function Row({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const { language } = useApp();
  return (
    <View style={[styles.row, { flexDirection: language === 'ar' ? 'row-reverse' : 'row' }, style]}>
      {children}
    </View>
  );
}
export function Button({
  title,
  onPress,
  secondary = false,
  disabled = false,
  expanded,
  icon,
  quiet = false,
  danger = false,
}: {
  title: string;
  onPress: () => void | Promise<void>;
  secondary?: boolean;
  disabled?: boolean;
  expanded?: boolean;
  icon?: IconName;
  quiet?: boolean;
  danger?: boolean;
}) {
  const { language } = useApp();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled, expanded }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        secondary && styles.secondary,
        quiet && { backgroundColor: 'transparent', minHeight: 48, paddingVertical: 10 },
        danger && { backgroundColor: '#faeded' },
        {
          opacity: disabled ? 0.5 : pressed ? 0.75 : 1,
          flexDirection: language === 'ar' ? 'row-reverse' : 'row',
          gap: 10,
        },
      ]}
    >
      {icon && (
        <Icon
          name={icon}
          rtl={language === 'ar'}
          color={danger ? palette.danger : secondary || quiet ? palette.accent : 'white'}
        />
      )}
      <Text
        style={[
          styles.buttonText,
          { fontFamily: font(language, true) },
          (secondary || quiet) && { color: palette.accent },
          danger && { color: palette.danger },
        ]}
      >
        {title}
      </Text>
    </Pressable>
  );
}
export function Field({
  label,
  hint,
  ...props
}: TextInputProps & { label: string; hint?: string }) {
  const { language } = useApp();
  const latin =
    props.keyboardType === 'email-address' ||
    props.keyboardType === 'number-pad' ||
    props.keyboardType === 'phone-pad' ||
    props.secureTextEntry ||
    props.inputMode === 'numeric';
  return (
    <View>
      <Text
        style={[
          styles.label,
          { fontFamily: font(language, true), textAlign: language === 'ar' ? 'right' : 'left' },
        ]}
      >
        {label}
      </Text>
      <TextInput
        accessibilityLabel={label}
        autoCorrect={false}
        autoCapitalize="none"
        placeholderTextColor={palette.muted}
        {...props}
        style={[
          styles.input,
          {
            fontFamily: font(latin ? 'en' : language),
            textAlign: latin ? 'left' : language === 'ar' ? 'right' : 'left',
            writingDirection: latin ? 'ltr' : language === 'ar' ? 'rtl' : 'ltr',
          },
          props.multiline && { minHeight: 120, textAlignVertical: 'top' },
          props.style,
        ]}
      />
      {hint && (
        <Copy muted style={{ marginTop: 7 }}>
          {hint}
        </Copy>
      )}
    </View>
  );
}
export function Busy() {
  const { t } = useApp();
  return (
    <ActivityIndicator
      accessibilityLabel={t('loading')}
      size="large"
      color={palette.accent}
      style={{ padding: 20 }}
    />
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
    <Row style={{ gap: 8 }}>
      {options.map((option) => (
        <Pressable
          key={option}
          accessibilityRole="radio"
          accessibilityLabel={label(option)}
          accessibilityState={{ checked: option === value, disabled }}
          aria-checked={option === value}
          disabled={disabled}
          onPress={() => onChange(option)}
          style={[
            styles.button,
            {
              minHeight: 48,
              paddingVertical: 11,
              paddingHorizontal: 14,
              borderRadius: 12,
              flexGrow: 1,
            },
            option !== value && styles.secondary,
            { opacity: disabled ? 0.5 : 1 },
          ]}
        >
          <Text
            style={[
              styles.buttonText,
              { fontFamily: font(language, true), fontSize: 16 },
              option !== value && { color: palette.accent },
            ]}
          >
            {label(option)}
          </Text>
        </Pressable>
      ))}
    </Row>
  );
}
export function MenuRow({
  title,
  detail,
  icon = 'next',
  onPress,
}: {
  title: string;
  detail?: string;
  icon?: IconName;
  onPress: () => void;
}) {
  const { language } = useApp();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint={detail}
      onPress={onPress}
      style={({ pressed }) => ({
        paddingVertical: 18,
        paddingHorizontal: 18,
        minHeight: 76,
        borderBottomWidth: 1,
        borderColor: palette.line,
        backgroundColor: pressed ? palette.soft : palette.white,
        flexDirection: language === 'ar' ? 'row-reverse' : 'row',
        alignItems: 'center',
        gap: 14,
      })}
    >
      <Icon name={icon} />
      <View style={{ flex: 1, gap: 5 }}>
        <Copy bold>{title}</Copy>
        {detail && <Copy muted>{detail}</Copy>}
      </View>
      <Icon name="next" size={20} color={palette.muted} rtl={language === 'ar'} />
    </Pressable>
  );
}
export function Notice({
  children,
  tone = 'blue',
}: {
  children: React.ReactNode;
  tone?: 'blue' | 'warning' | 'success';
}) {
  return (
    <Card
      style={{
        backgroundColor:
          tone === 'warning'
            ? palette.warningSoft
            : tone === 'success'
              ? palette.successSoft
              : palette.soft,
        borderWidth: 0,
      }}
    >
      <Copy>{children}</Copy>
    </Card>
  );
}
export function Empty({
  title,
  body,
  action,
  onPress,
}: {
  title: string;
  body?: string;
  action?: string;
  onPress?: () => void;
}) {
  return (
    <Card>
      <Copy bold>{title}</Copy>
      {body && <Copy muted>{body}</Copy>}
      {action && onPress && <Button title={action} onPress={onPress} />}
    </Card>
  );
}
export function StatusBadge({ status, label }: { status: string; label?: string }) {
  const { t, language } = useApp();
  const good = ['taken', 'accepted', 'completed'].includes(status),
    bad = ['missed', 'skipped', 'cancelled', 'revoked', 'rejected'].includes(status);
  return (
    <View
      style={[
        styles.badge,
        {
          alignSelf: language === 'ar' ? 'flex-end' : 'flex-start',
          backgroundColor: good ? palette.successSoft : bad ? palette.warningSoft : palette.soft,
        },
      ]}
    >
      <Copy
        muted
        bold
        style={{
          color: good ? palette.success : bad ? palette.warning : palette.accent,
          fontSize: 15,
        }}
      >
        {label ?? t(status as Parameters<typeof t>[0])}
      </Copy>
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
