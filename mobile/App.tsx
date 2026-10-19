import Constants from 'expo-constants';
import React, { useEffect, useState } from 'react';
import {
  BackHandler,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { AppProvider, useApp } from './src/AppContext';
import { Button, Busy, Copy, palette, useAction } from './src/components/ui';
import { AuthScreen } from './src/screens/AuthScreen';
import { TodayScreen } from './src/screens/TodayScreen';
import { TreatmentScreen } from './src/screens/TreatmentScreen';
import { TeamScreen } from './src/screens/TeamScreen';
import { InboxScreen } from './src/screens/InboxScreen';
import { SmartBoxScreen } from './src/screens/SmartBoxScreen';
import { AccountScreen } from './src/screens/AccountScreen';
import { HistoryScreen } from './src/screens/HistoryScreen';
import type { Destination } from './src/core/navigation';
import type { MessageKey } from './src/i18n';

type Tab = Exclude<Destination, 'history'>;
function Application() {
  const { ready, session, user, language, t, api } = useApp(),
    { run, busy } = useAction();
  const [tab, setTab] = useState<Destination>('today');
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (tab !== 'history') return false;
      setTab('today');
      return true;
    });
    return () => subscription.remove();
  }, [tab]);
  if (!ready)
    return (
      <View style={layout.center}>
        <Busy />
      </View>
    );
  const restricted = session?.role === 'doctor_pending' || session?.role === 'admin';
  const tabs: Tab[] = restricted
    ? ['account']
    : session?.role === 'doctor'
      ? ['treatment', 'team', 'inbox', 'account']
      : session?.role === 'patient'
        ? ['today', 'treatment', 'box', 'team', 'inbox', 'account']
        : ['today', 'treatment', 'team', 'inbox', 'account'];
  const active =
    tab === 'history' && session?.role === 'patient'
      ? tab
      : tabs.includes(tab as Tab)
        ? tab
        : tabs[0];
  const verified = user?.emailVerified ?? session?.emailVerified;
  return (
    <SafeAreaView style={layout.safe}>
      <StatusBar style="dark" />
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={layout.root}
      >
        <View style={[layout.header, language === 'ar' && { flexDirection: 'row-reverse' }]}>
          <View style={layout.logo}>
            <View style={layout.pill} />
          </View>
          <Text style={layout.brand}>{t('brand')}</Text>
        </View>
        {['local-preview', 'preview'].includes(Constants.expoConfig?.extra?.buildChannel) && (
          <View style={layout.verification}>
            <Copy muted>{t('previewMode')}</Copy>
          </View>
        )}
        {!session ? (
          <AuthScreen />
        ) : (
          <>
            <View key={session.userId + ':' + session.role} style={layout.content}>
              {!verified && (
                <View style={layout.verification}>
                  <Copy>{t('verifyTitle')}</Copy>
                  <Copy muted>{t('verifyBody')}</Copy>
                  <Button
                    secondary
                    title={t('resend')}
                    disabled={busy}
                    onPress={() =>
                      run(async () => {
                        if (user)
                          await api.publicRequest('/auth/request-verification', {
                            email: user.email,
                          });
                      })
                    }
                  />
                </View>
              )}
              {active === 'history' ? (
                <HistoryScreen navigate={setTab} />
              ) : active === 'today' ? (
                <TodayScreen navigate={setTab} />
              ) : active === 'treatment' ? (
                <TreatmentScreen navigate={setTab} />
              ) : active === 'box' ? (
                <SmartBoxScreen />
              ) : active === 'team' ? (
                <TeamScreen />
              ) : active === 'inbox' ? (
                <InboxScreen />
              ) : (
                <AccountScreen />
              )}
            </View>
            <View style={[layout.tabs, language === 'ar' && { flexDirection: 'row-reverse' }]}>
              {tabs.map((value) => (
                <Pressable
                  key={value}
                  accessibilityRole="tab"
                  accessibilityState={{
                    selected: value === active || (active === 'history' && value === 'today'),
                  }}
                  onPress={() => setTab(value)}
                  style={[
                    layout.tab,
                    (value === active || (active === 'history' && value === 'today')) &&
                      layout.selected,
                  ]}
                >
                  <Text
                    style={[
                      layout.tabText,
                      (value === active || (active === 'history' && value === 'today')) && {
                        color: palette.accent,
                        fontWeight: '700',
                      },
                    ]}
                  >
                    {t(value as MessageKey)}
                  </Text>
                </Pressable>
              ))}
            </View>
          </>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
export default function App() {
  return (
    <SafeAreaProvider>
      <AppProvider>
        <Application />
      </AppProvider>
    </SafeAreaProvider>
  );
}
const layout = StyleSheet.create({
  safe: { flex: 1, backgroundColor: palette.paper },
  root: { flex: 1 },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.paper,
  },
  header: {
    paddingHorizontal: 24,
    paddingVertical: 14,
    flexDirection: 'row',
    gap: 12,
    alignItems: 'center',
    borderBottomWidth: 1,
    borderColor: palette.line,
  },
  logo: {
    width: 34,
    height: 34,
    borderRadius: 12,
    backgroundColor: palette.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pill: {
    width: 20,
    height: 9,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: 'white',
    transform: [{ rotate: '-40deg' }],
  },
  brand: { fontSize: 17, fontWeight: '700', color: palette.ink },
  content: { flex: 1 },
  verification: { backgroundColor: '#fff3d9', padding: 16, gap: 6 },
  tabs: {
    flexDirection: 'row',
    paddingHorizontal: 8,
    paddingVertical: 10,
    gap: 3,
    borderTopWidth: 1,
    borderColor: palette.line,
    backgroundColor: palette.white,
  },
  tab: {
    flex: 1,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    paddingHorizontal: 3,
  },
  selected: { backgroundColor: palette.soft },
  tabText: { fontSize: 12, color: palette.muted, textAlign: 'center' },
});
