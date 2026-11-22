import React, { useEffect, useRef } from 'react';
import { AppState, Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { useApp } from '../AppContext';
import { ApiError } from '../core/client';
import type { Navigate } from '../core/navigation';
import type { Notification } from '../core/types';
import { notificationDestination, notificationId } from '../core/notificationNavigation';

/** Warm and cold notification taps use an authenticated lookup, never raw route parameters. */
export function NotificationNavigation({ navigate }: { navigate: Navigate }) {
  const { api, session, ready } = useApp();
  const latest = useRef(navigate);
  latest.current = navigate;
  useEffect(() => {
    if (!ready || !session || Platform.OS === 'web') return;
    let active = true,
      working = false;
    let queued: Notifications.NotificationResponse | null = null;
    const handled = new Set<string>();
    const open = async (response: Notifications.NotificationResponse | null) => {
      if (!response || !active) return;
      const key = response.notification.request.identifier + ':' + response.actionIdentifier;
      if (handled.has(key)) return;
      if (working) {
        queued = response;
        return;
      }
      working = true;
      const epoch = api.epoch();
      try {
        const id = notificationId(response.notification.request.content.data ?? {});
        if (id) {
          const item = await api.request<Notification>('/api/notifications/' + id);
          if (!active || api.epoch() !== epoch) return;
          const target = notificationDestination(item, session.role);
          latest.current(target.name, target.params);
          await api.request('/api/notifications/' + id, 'PUT', { read: true }).catch(() => {});
        } else if (session.role === 'patient') latest.current('today');
        handled.add(key);
        await Notifications.clearLastNotificationResponseAsync();
      } catch (error) {
        if (error instanceof ApiError && [403, 404].includes(error.status))
          await Notifications.clearLastNotificationResponseAsync().catch(() => {});
        // Keep a network-failed cold tap available for retry when the phone reconnects.
      } finally {
        working = false;
        const next = queued;
        queued = null;
        if (next && active) void open(next);
      }
    };
    Notifications.getLastNotificationResponseAsync()
      .then(open)
      .catch(() => {});
    const taps = Notifications.addNotificationResponseReceivedListener((response) => {
      void open(response);
    });
    const foreground = AppState.addEventListener('change', (state) => {
      if (state === 'active')
        Notifications.getLastNotificationResponseAsync()
          .then(open)
          .catch(() => {});
    });
    return () => {
      active = false;
      taps.remove();
      foreground.remove();
    };
  }, [api, ready, session?.userId]);
  return null;
}
