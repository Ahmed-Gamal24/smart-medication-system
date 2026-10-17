import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import type { Occurrence } from '../core/types';
let work: Promise<void> = Promise.resolve();
function serialized<T>(operation: () => Promise<T>): Promise<T> {
  const result = work.then(operation);
  work = result.then(
    () => {},
    () => {},
  );
  return result;
}
export function enableReminders(
  doses: Occurrence[],
  title: string,
  body: string,
  askPermission = true,
  stillCurrent = () => true,
): Promise<boolean> {
  return serialized(async () => {
    if (!stillCurrent()) return false;
    if (Platform.OS === 'android')
      await Notifications.setNotificationChannelAsync('medication', {
        name: 'Medication reminders',
        importance: Notifications.AndroidImportance.DEFAULT,
        lockscreenVisibility: Notifications.AndroidNotificationVisibility.PRIVATE,
      });
    let permissions = await Notifications.getPermissionsAsync();
    if (!permissions.granted && askPermission)
      permissions = await Notifications.requestPermissionsAsync();
    if (!permissions.granted || !stillCurrent()) return false;
    await Notifications.cancelAllScheduledNotificationsAsync();
    const now = Date.now();
    const upcoming = doses
      .filter(
        (dose) =>
          dose.status === 'pending' &&
          Date.parse(dose.scheduledAt) > now &&
          Date.parse(dose.scheduledAt) <= now + 86400000,
      )
      .slice(0, 40);
    for (const dose of upcoming) {
      if (!stillCurrent()) return false;
      await Notifications.scheduleNotificationAsync({
        identifier: 'dose-' + dose.id,
        content: { title, body, data: { occurrenceId: dose.id }, sound: 'default' },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: new Date(dose.scheduledAt),
          channelId: 'medication',
        },
      });
    }
    return true;
  });
}
export function cancelDoseReminder(id: string): Promise<void> {
  return serialized(() => Notifications.cancelScheduledNotificationAsync('dose-' + id));
}
export function clearReminders(): Promise<void> {
  return serialized(() => Notifications.cancelAllScheduledNotificationsAsync());
}
