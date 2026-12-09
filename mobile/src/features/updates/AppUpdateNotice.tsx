import React, { useEffect, useState } from 'react';
import { AppState, Linking, Platform, View } from 'react-native';
import Constants from 'expo-constants';
import { Button, Copy, palette, useWords } from '../../components/ui';
import { privateStorage } from '../../platform/storage';
import { checkRelease, type AvailableRelease } from './release';

/** One optional prompt per published build, shared across account changes on the same phone. */
export function AppUpdateNotice() {
  const w = useWords();
  const [release, setRelease] = useState<AvailableRelease | null>(null);
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const config = Constants.expoConfig;
    const origin = config?.extra?.apiOrigin;
    const installed = {
      applicationId: config?.android?.package ?? '',
      versionCode: config?.android?.versionCode ?? 0,
    };
    if (typeof origin !== 'string' || !origin.startsWith('https://')) return;
    let active = true,
      running = false,
      checkedAt = 0;
    const check = async () => {
      if (running || (checkedAt && Date.now() - checkedAt < 12 * 60 * 60 * 1000)) return;
      running = true;
      try {
        const next = await checkRelease(origin, installed);
        checkedAt = Date.now();
        if (!next) return;
        const dismissed = await privateStorage.get('app-update-dismissed');
        if (active && dismissed !== String(next.versionCode)) setRelease(next);
      } catch {
        /* Storage errors must not affect app startup. */
      } finally {
        running = false;
      }
    };
    void check();
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'active') void check();
    });
    return () => {
      active = false;
      listener.remove();
    };
  }, []);
  if (!release) return null;
  return (
    <View
      style={{ paddingHorizontal: 16, paddingVertical: 10, gap: 4, backgroundColor: palette.soft }}
    >
      <Copy bold>
        {w(`Dawak ${release.version} is available`, `نسخة جديدة من دواك ${release.version}`)}
      </Copy>
      <Copy muted>
        {w(
          'Install over this version. Keep your existing app.',
          'ثبّت التحديث فوق النسخة الحالية، من غير ما تمسح التطبيق.',
        )}
      </Copy>
      <Button
        quiet
        title={w('Download update', 'تنزيل التحديث')}
        onPress={() => {
          void Linking.openURL(release.downloadPage).catch(() => {});
        }}
      />
      <Button
        quiet
        title={w('Later', 'لاحقًا')}
        onPress={() => {
          setRelease(null);
          void privateStorage
            .set('app-update-dismissed', String(release.versionCode))
            .catch(() => {});
        }}
      />
    </View>
  );
}
