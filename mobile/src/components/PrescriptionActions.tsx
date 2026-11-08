import React, { useRef, useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useApp } from '../AppContext';
import { ApiError, UserFacingError } from '../core/client';
import type { PatientProfile, Treatment } from '../core/types';
import { sharePrescription } from '../platform/prescriptionSharing';
import { clearReminders } from '../platform/reminders';
import { Icon } from '../design/icons';
import { Button, Copy, MenuRow, Notice, palette, useWords } from './ui';

export function PrescriptionActions({
  treatment,
  onChanged,
}: {
  treatment: Treatment;
  onChanged?: () => void;
}) {
  const {
      api,
      session,
      user,
      t,
      language,
      report,
      refreshReminders,
      setReminders,
      reminderStatus,
    } = useApp(),
    w = useWords();
  const [open, setOpen] = useState(false),
    [confirm, setConfirm] = useState(false),
    [busy, setBusy] = useState(false);
  const pending = useRef(false);
  if (session?.role !== 'patient' || session.userId !== treatment.patientId) return null;
  const allowed =
    treatment.status === 'active' &&
    treatment.medications.some(
      (d) => d.assignable && d.schedules.some((s) => s.frequency !== 'as_needed'),
    );
  const deviceOff = reminderStatus === 'off' || reminderStatus === 'denied';
  const close = () => {
    if (!pending.current) {
      setOpen(false);
      setConfirm(false);
    }
  };
  const execute = async (operation: (current: () => boolean) => Promise<void>) => {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    const epoch = api.epoch(),
      owner = session.userId;
    const current = () => api.epoch() === epoch && api.current()?.userId === owner;
    try {
      await operation(current);
    } catch (error) {
      if (current()) report(error);
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };
  const toggle = () =>
    execute(async (current) => {
      if (!(user?.emailVerified ?? session.emailVerified))
        throw new UserFacingError(t('verifyBody'));
      const enabled = !treatment.remindersEnabled;
      await api.request('/api/treatments/' + treatment.id + '/reminders', 'PUT', { enabled });
      if (!current()) return;
      onChanged?.();
      setOpen(false);
      setConfirm(false);
      if (!enabled) {
        // Explicit opt-out must stop old alarms even if refreshing the network snapshot fails.
        await clearReminders();
        if (!current()) return;
        await refreshReminders();
        if (current())
          Alert.alert(
            w('Reminders stopped', 'تم إيقاف التذكيرات'),
            w(
              'The prescription and earlier dose records are kept.',
              'الروشتة وسجل الجرعات السابقة محفوظين.',
            ),
          );
      } else {
        try {
          const active = await setReminders(true);
          if (current())
            Alert.alert(
              active
                ? w('Reminders are ready', 'التذكيرات جاهزة')
                : w('Prescription selected', 'تم اختيار الروشتة'),
              active
                ? w(
                    'You will be reminded at the recorded medicine times.',
                    'هنذكّرك بمواعيد الأدوية المسجّلة.',
                  )
                : w(
                    'Allow notifications and exact alarms on this phone to hear the reminders.',
                    'اسمح بالإشعارات والتوقيت الدقيق على الموبايل علشان توصلك التذكيرات.',
                  ),
            );
        } catch {
          if (current()) {
            Alert.alert(
              w('Prescription selected', 'تم حفظ اختيار الروشتة'),
              w(
                'Phone reminders still need setup. Open Settings → Reminders to finish.',
                'تذكيرات الموبايل لسه محتاجة تفعيل. افتح الإعدادات ← التذكيرات لإكمالها.',
              ),
            );
          }
        }
      }
    });
  const share = () =>
    execute(async (current) => {
      const rx = await api.request<Treatment>('/api/treatments/' + treatment.id);
      if (!current() || rx.patientId !== ownerId()) return;
      let timezone = 'Africa/Cairo';
      try {
        timezone = (await api.request<PatientProfile>('/patients/by-user/' + rx.patientId))
          .timezone;
      } catch (error) {
        if (!(error instanceof ApiError && error.status === 404)) throw error;
      }
      if (!current()) return;
      setOpen(false);
      await sharePrescription(rx, language, timezone, current);
    });
  const ownerId = () => api.current()?.userId;
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          w('Prescription options', 'خيارات الروشتة') +
          ' · ' +
          (treatment.doctorName || treatment.diagnosis || treatment.startDate)
        }
        accessibilityState={{ expanded: open, disabled: busy }}
        disabled={busy}
        onPress={() => {
          setConfirm(false);
          setOpen(true);
        }}
        style={({ pressed }) => ({
          width: 48,
          height: 48,
          borderRadius: 15,
          backgroundColor: palette.soft,
          alignItems: 'center',
          justifyContent: 'center',
          opacity: pressed ? 0.6 : 1,
        })}
      >
        <Icon name="more" />
      </Pressable>
      <Modal visible={open} transparent animationType="slide" onRequestClose={close}>
        <View style={sheet.overlay}>
          <Pressable
            style={StyleSheet.absoluteFill}
            accessibilityLabel={t('cancel')}
            accessibilityRole="button"
            onPress={close}
          />
          <SafeAreaView edges={['bottom']} style={sheet.content} accessibilityViewIsModal>
            <ScrollView contentContainerStyle={{ padding: 22, gap: 16 }}>
              <View pointerEvents={busy ? 'none' : 'auto'} style={{ gap: 16 }}>
                <Copy heading>
                  {confirm
                    ? treatment.remindersEnabled
                      ? w('Stop these reminders?', 'إيقاف تذكيرات الروشتة؟')
                      : w('Turn this into reminders?', 'تحويل الروشتة لتذكيرات؟')
                    : w('Prescription options', 'خيارات الروشتة')}
                </Copy>
                <Copy muted>{treatment.doctorName || w('My medication plan', 'خطة دوائي')}</Copy>
                {confirm ? (
                  <>
                    <Notice>
                      {treatment.remindersEnabled
                        ? w(
                            'Only this prescription’s reminders will stop. Your treatment record stays available.',
                            'هتتوقف تذكيرات الروشتة دي فقط. سجلك العلاجي يفضل متاح.',
                          )
                        : w(
                            'Use the recorded dose times. Reminders start from now, within the course dates.',
                            'هنستخدم مواعيد الجرعات المسجّلة. التذكيرات تبدأ من دلوقتي وخلال مدة العلاج.',
                          )}
                    </Notice>
                    <Button
                      icon="bell"
                      title={
                        treatment.remindersEnabled
                          ? w('Stop prescription reminders', 'إيقاف تذكيرات الروشتة')
                          : w('Enable prescription reminders', 'تفعيل تذكيرات الروشتة')
                      }
                      onPress={toggle}
                      disabled={busy}
                    />
                  </>
                ) : (
                  <>
                    {(allowed || treatment.remindersEnabled) && (
                      <MenuRow
                        icon="bell"
                        title={
                          treatment.remindersEnabled
                            ? w('Stop prescription reminders', 'إيقاف تذكيرات الروشتة')
                            : w('Turn medicines into reminders', 'تحويل الأدوية إلى تذكيرات')
                        }
                        detail={w(
                          'Choose reminders for this prescription',
                          'اختار التذكيرات للروشتة دي',
                        )}
                        onPress={() => setConfirm(true)}
                      />
                    )}
                    {treatment.remindersEnabled && deviceOff && (
                      <MenuRow
                        icon="settings"
                        title={w('Enable reminders on this phone', 'تفعيل التنبيهات على الموبايل')}
                        onPress={() =>
                          execute(async (current) => {
                            const enabled = await setReminders(true);
                            if (enabled && current()) setOpen(false);
                          })
                        }
                      />
                    )}
                    <MenuRow
                      icon="share"
                      title={w('Share', 'مشاركة')}
                      detail={w(
                        'Create a PDF and choose an app',
                        'تصدير PDF واختيار تطبيق للمشاركة',
                      )}
                      onPress={share}
                    />
                  </>
                )}
                {busy && <Copy muted>{w('Preparing…', 'جارٍ التجهيز…')}</Copy>}
                <Button secondary title={t('cancel')} onPress={close} disabled={busy} />
              </View>
            </ScrollView>
          </SafeAreaView>
        </View>
      </Modal>
    </>
  );
}
const sheet = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: '#10203888' },
  content: {
    backgroundColor: '#fff',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    maxHeight: '92%',
  },
});
