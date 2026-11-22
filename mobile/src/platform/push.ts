import { hasPushConfiguration } from '../core/pushConfiguration';
import { privateStorage } from './storage';
import { Platform } from 'react-native';
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import type { ApiClient } from '../core/client';

export function pushBuildConfigured(): boolean {
  return hasPushConfiguration(Constants.expoConfig?.extra, Platform.OS);
}
export async function enablePush(
  api: ApiClient,
  askPermission = true,
  medicationEnabled = true,
): Promise<boolean> {
  const projectId = Constants.expoConfig?.extra?.eas?.projectId;
  if (!projectId || !api.current()) return false;
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('medication', {
      name: 'Medication updates',
      importance: Notifications.AndroidImportance.DEFAULT,
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PRIVATE,
    });
    await Notifications.setNotificationChannelAsync('care-requests', {
      name: 'Doctor access requests',
      importance: Notifications.AndroidImportance.DEFAULT,
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PRIVATE,
    });
  }
  let permission = await Notifications.getPermissionsAsync();
  if (!permission.granted && askPermission)
    permission = await Notifications.requestPermissionsAsync();
  if (!permission.granted) return false;
  const userId = api.current()?.userId;
  const token = await Notifications.getExpoPushTokenAsync({ projectId });
  if (api.current()?.userId !== userId) return false;
  await api.request('/api/push-devices', 'POST', {
    token: token.data,
    platform: Platform.OS,
    medicationEnabled,
  });
  return true;
}

export async function enableCareNotifications(
  api: ApiClient,
  askPermission = true,
): Promise<'enabled' | 'unavailable' | 'denied'> {
  const owner = api.current()?.userId;
  if (!owner || !pushBuildConfigured()) return 'unavailable';
  const capability = await api.request<{ enabled: boolean }>('/api/push-devices/capabilities');
  if (!capability.enabled) return 'unavailable';
  const medicationEnabled = (await privateStorage.get('push-' + owner)) === 'true';
  if (!(await enablePush(api, askPermission, medicationEnabled))) return 'denied';
  if (api.current()?.userId !== owner) return 'denied';
  await privateStorage.set('care-push-' + owner, 'true');
  return 'enabled';
}
