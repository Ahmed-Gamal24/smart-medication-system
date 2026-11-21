import { useEffect, useRef, useState } from 'react';
import { Linking, Platform } from 'react-native';
import { useWords } from '../../components/ui';
import { currentLocation } from './location';
import type { LocationFailure } from './locationRequest';
export function useDeviceLocation(purpose: 'clinic' | 'search') {
  const w = useWords(),
    controller = useRef<AbortController | null>(null);
  const [message, setMessage] = useState(''),
    [reason, setReason] = useState<LocationFailure | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  const locate = async () => {
    controller.current?.abort();
    const request = new AbortController();
    controller.current = request;
    setReason(null);
    setMessage(w('Finding your location…', 'جارٍ تحديد موقعك…'));
    const result = await currentLocation(purpose, request.signal);
    if (request.signal.aborted) return null;
    if (result.ok) {
      setMessage(
        w(
          `Location selected · accuracy about ${Math.ceil(result.accuracy)} m.`,
          `تم تحديد الموقع · الدقة حوالي ${Math.ceil(result.accuracy)} متر.`,
        ),
      );
      return result.point;
    }
    setReason(result.reason);
    const messages: Record<LocationFailure, [string, string]> = {
      denied: [
        'Location permission was declined. Allow it when retrying, or choose a governorate.',
        'لم تسمح باستخدام الموقع. اسمح به عند إعادة المحاولة، أو اختار المحافظة.',
      ],
      blocked: [
        'Location permission is blocked. Enable it in app settings.',
        'صلاحية الموقع مقفولة. فعّلها من إعدادات التطبيق.',
      ],
      'services-disabled': [
        'Phone location is off. Enable it, then try again.',
        'خدمة الموقع في الموبايل مقفولة. فعّلها وجرّب تاني.',
      ],
      timeout: [
        'A location could not be found in time. Try near a window or select the location on the map.',
        'تعذّر تحديد الموقع في الوقت المتاح. جرّب قرب شباك أو حدده على الخريطة.',
      ],
      accuracy: [
        'Location accuracy is too low. Enable precise location or choose the clinic on the map.',
        'دقة الموقع ضعيفة. فعّل الموقع الدقيق أو حدد العيادة على الخريطة.',
      ],
      unavailable: [
        'Location is unavailable. Retry, or continue using the governorate and map.',
        'الموقع غير متاح حاليًا. جرّب تاني أو استخدم المحافظة والخريطة.',
      ],
      cancelled: ['Location cancelled.', 'تم إلغاء تحديد الموقع.'],
    };
    setMessage(w(...messages[result.reason]));
    return null;
  };
  const openSettings = async () => {
    try {
      if (reason === 'services-disabled' && Platform.OS === 'android')
        await Linking.sendIntent('android.settings.LOCATION_SOURCE_SETTINGS');
      else await Linking.openSettings();
    } catch {
      setMessage(
        w(
          'Open phone Settings and enable location for Dawak.',
          'افتح إعدادات الموبايل وفعّل الموقع لتطبيق دواك.',
        ),
      );
    }
  };
  return {
    locate,
    message,
    openSettings,
    needsSettings: reason === 'blocked' || reason === 'services-disabled',
    cancel: () => controller.current?.abort(),
    clear: () => {
      controller.current?.abort();
      setMessage('');
      setReason(null);
    },
  };
}
