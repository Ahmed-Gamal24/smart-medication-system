import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';
import * as Notifications from 'expo-notifications';
import { dismissalFor, iosRequests, ReminderError, type ReminderPlan } from '../core/reminders';
import type { Occurrence } from '../core/types';

type NativeScheduler = {
  replace(json: string): Promise<void>;
  clear(): Promise<void>;
  bind(owner: string): Promise<void>;
  dismiss(owner: string, schedule: string, date: string): Promise<void>;
  status(): Promise<{
    enabled: boolean;
    exact: boolean;
    count: number;
    fullScreen?: boolean;
    alarm?: boolean;
  }>;
  alarmSettings?(): Promise<void>;
  testAlarm?(): Promise<void>;
  pendingConfirmations?(owner: string): Promise<string>;
  acknowledgeConfirmation?(owner: string, event: string): Promise<void>;
};
const native = requireOptionalNativeModule<NativeScheduler>('MedicationReminders');
export const alarmConfirmationStore = {
  pending: async (
    owner: string,
  ): Promise<import('../core/alarmConfirmations').NativeConfirmation[]> =>
    native?.pendingConfirmations ? JSON.parse(await native.pendingConfirmations(owner)) : [],
  acknowledge: async (owner: string, event: string) => {
    await native?.acknowledgeConfirmation?.(owner, event);
  },
};
export async function medicationAlarmStatus() {
  if (Platform.OS !== 'android' || !native) return null;
  return native.status();
}
export async function openMedicationAlarmSettings() {
  if (!native?.alarmSettings) throw new ReminderError('remindersNativeBuild');
  await native.alarmSettings();
}
export function testMedicationAlarm() {
  return serialized(async () => {
    if (!native?.testAlarm) throw new ReminderError('remindersNativeBuild');
    await native.testAlarm();
  });
}
let work: Promise<unknown> = Promise.resolve();
function serialized<T>(operation: () => Promise<T>): Promise<T> {
  const result = work.then(operation);
  work = result.catch(() => {});
  return result;
}
export function bindReminderAccount(owner: string, stillCurrent: () => boolean): Promise<void> {
  return serialized(async () => {
    if (!stillCurrent()) return;
    await native?.bind(owner);
    if (Platform.OS === 'ios') {
      const saved = await Notifications.getAllScheduledNotificationsAsync();
      if (stillCurrent() && saved.some((request) => request.content.data?.patientId !== owner))
        await Notifications.cancelAllScheduledNotificationsAsync();
    }
  });
}
export function configureReminderPresentation(signedIn: () => boolean) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: signedIn(),
      shouldShowList: signedIn(),
      shouldPlaySound: signedIn(),
      shouldSetBadge: false,
    }),
  });
}
export function enableReminders(
  plan: ReminderPlan,
  title: string,
  body: string,
  askPermission = true,
  stillCurrent = () => true,
): Promise<boolean> {
  return serialized(async () => {
    if (!stillCurrent()) return false;
    if (Platform.OS === 'android' && (!native?.testAlarm || !native?.alarmSettings))
      throw new ReminderError('remindersNativeBuild');
    const ios = Platform.OS === 'ios' ? iosRequests(plan) : null;
    let permissions = await Notifications.getPermissionsAsync();
    if (!permissions.granted && askPermission)
      permissions = await Notifications.requestPermissionsAsync();
    if (!permissions.granted || !stillCurrent()) return false;
    if (Platform.OS === 'android') {
      let exact = await Notifications.getExactAlarmPermissionsAsync();
      if (!exact.granted && askPermission)
        exact = await Notifications.requestExactAlarmPermissionsAsync();
      if (!stillCurrent()) return false;
      if (!exact.granted) throw new ReminderError('remindersExactAccess');
      await native!.replace(
        JSON.stringify({
          patientId: plan.patientId,
          timezone: plan.timezone,
          rules: plan.rules,
          dismissals: plan.dismissals,
          title,
          body,
        }),
      );
      if (!stillCurrent()) {
        await native!.clear();
        return false;
      }
      // Remove the old rolling 24h Expo alarms after the native replacement succeeds.
      await Notifications.cancelAllScheduledNotificationsAsync();
      const status = await native!.status();
      if (!status.enabled) throw new ReminderError('remindersChannelDisabled');
      if (askPermission && stillCurrent() && status.alarm && status.fullScreen === false)
        await native!.alarmSettings?.();
      return stillCurrent();
    }
    if (!ios) throw new ReminderError('remindersUnavailable');
    await Notifications.cancelAllScheduledNotificationsAsync();
    try {
      for (const n of ios.dates) {
        if (!stillCurrent()) throw new ReminderError('remindersUnavailable');
        await Notifications.scheduleNotificationAsync({
          identifier: n.id,
          content: {
            title,
            body,
            data: { patientId: plan.patientId, scheduleId: n.scheduleId, localDate: n.localDate },
            sound: 'default',
          },
          trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(n.at) },
        });
      }
      for (const n of ios.repeats) {
        if (!stillCurrent()) throw new ReminderError('remindersUnavailable');
        await Notifications.scheduleNotificationAsync({
          identifier: n.id,
          content: {
            title,
            body,
            data: { patientId: plan.patientId, scheduleId: n.scheduleId },
            sound: 'default',
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.CALENDAR,
            repeats: true,
            timezone: plan.timezone,
            weekday: n.weekday,
            hour: n.hour,
            minute: n.minute,
            second: n.second,
          },
        });
      }
      if (!stillCurrent()) throw new ReminderError('remindersUnavailable');
      const saved = await Notifications.getAllScheduledNotificationsAsync();
      if (saved.length !== ios.dates.length + ios.repeats.length)
        throw new ReminderError('remindersUnavailable');
      return true;
    } catch (error) {
      await Notifications.cancelAllScheduledNotificationsAsync();
      throw error;
    }
  });
}
export function cancelDoseReminder(dose: Occurrence): Promise<void> {
  return serialized(async () => {
    const { owner, schedule, date } = dismissalFor(dose);
    await native?.dismiss(owner, schedule, date);
    // A confirmed dose must not cancel tomorrow's recurring iOS alarm.
    await Notifications.cancelScheduledNotificationAsync(`dose-${schedule}-${date}`);
    await Notifications.cancelScheduledNotificationAsync('dose-' + dose.id);
  });
}
export function clearReminders(): Promise<void> {
  return serialized(async () => {
    await native?.clear();
    await Notifications.cancelAllScheduledNotificationsAsync();
    await Notifications.dismissAllNotificationsAsync();
  });
}
