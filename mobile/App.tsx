import Constants from 'expo-constants';
import React, { useEffect, useRef, useState } from 'react';
import {
  Alert,
  BackHandler,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { AppProvider, useApp } from './src/AppContext';
import {
  Button,
  Busy,
  Copy,
  Empty,
  Page,
  font,
  palette,
  useAction,
  useWords,
} from './src/components/ui';
import { Icon, type IconName } from './src/design/icons';
import { AuthScreen } from './src/screens/AuthScreen';
import { TodayScreen } from './src/screens/TodayScreen';
import { TreatmentScreen } from './src/screens/TreatmentScreen';
import { TeamScreen } from './src/screens/TeamScreen';
import { InboxScreen } from './src/screens/InboxScreen';
import { SmartBoxScreen } from './src/screens/SmartBoxScreen';
import { AccountScreen } from './src/screens/AccountScreen';
import { HistoryScreen } from './src/screens/HistoryScreen';
import { SpaceScreen } from './src/screens/SpaceScreen';
import { PatientsScreen } from './src/screens/PatientsScreen';
import { PatientScreen } from './src/screens/PatientScreen';
import { ProfileScreen } from './src/screens/ProfileScreen';
import { MedicineScreen } from './src/screens/MedicineScreen';
import { ComposerScreen } from './src/screens/ComposerScreen';
import { VisitScreen } from './src/screens/VisitScreen';
import { VersionsScreen } from './src/screens/VersionsScreen';
import { ProfessionalScreen } from './src/screens/ProfessionalScreen';
import { HelpScreen } from './src/screens/HelpScreen';
import { PatientCodeCard } from './src/components/PatientCodeCard';
import {
  rootDestinations,
  navigationStep,
  type Destination,
  type Navigate,
  type Route,
} from './src/core/navigation';
import { useResource } from './src/components/useResource';
import { ApiError } from './src/core/client';
import type { PatientProfile } from './src/core/types';
function PatientAccess({
  patientId,
  patientName,
  children,
  onBack,
}: {
  patientId: string;
  patientName?: string;
  children: React.ReactNode;
  onBack: () => void;
}) {
  const { t } = useApp(),
    w = useWords();
  const access = useResource<PatientProfile>('/patients/by-user/' + patientId);
  const valid = !!access.data || (access.error instanceof ApiError && access.error.status === 404);
  const denied = access.error instanceof ApiError && [401, 403].includes(access.error.status);
  const [admitted, setAdmitted] = useState(false);
  useEffect(() => {
    if (valid) setAdmitted(true);
    else if (denied) setAdmitted(false);
  }, [valid, denied]);
  return (
    <View style={{ flex: 1 }}>
      {(valid || (admitted && !denied)) && (
        <View style={{ flex: 1, display: valid ? 'flex' : 'none' }}>
          {patientName && (
            <View
              style={{ paddingHorizontal: 22, paddingVertical: 9, backgroundColor: palette.soft }}
            >
              <Copy bold>{patientName}</Copy>
            </View>
          )}
          {children}
        </View>
      )}
      {access.loading && (
        <Page>
          <Busy />
        </Page>
      )}
      {!access.loading && !valid && (
        <Page>
          <Empty
            title={
              denied
                ? w('Sharing is no longer available', 'المشاركة لم تعد متاحة')
                : t('connection')
            }
            body={w(
              'The patient record is hidden until access can be verified.',
              'سجل المريض مخفي لحد ما نتأكد من صلاحية الوصول.',
            )}
            action={t('tryAgain')}
            onPress={access.reload}
          />
          <Button secondary title={w('Back to patients', 'العودة للمرضى')} onPress={onBack} />
        </Page>
      )}
    </View>
  );
}
function Application() {
  const { ready, session, user, language, t, api } = useApp(),
    w = useWords(),
    { run, busy } = useAction();
  const serial = useRef(0);
  const owner = session ? session.userId + ':' + session.role : 'guest';
  const roots = rootDestinations(session?.role || 'patient');
  const [navigation, setNavigation] = useState<{ owner: string; stack: Route[] }>({
    owner: '',
    stack: [],
  });
  const stack =
    navigation.owner === owner && navigation.stack.length
      ? navigation.stack
      : [{ name: roots[0], key: owner + ':root' }];
  const route = stack[stack.length - 1],
    isRoot = stack.length === 1;
  const navigate: Navigate = (name, params = {}, options = {}) =>
    setNavigation((current) => {
      const previous =
        current.owner === owner && current.stack.length
          ? current.stack
          : [{ name: roots[0], key: owner + ':root' }];
      return {
        owner,
        stack: navigationStep(
          previous,
          session?.role || 'patient',
          {
            ...params,
            name,
            key: owner + ':' + ++serial.current,
          },
          options.replace,
        ),
      };
    });
  const back = () => {
    const leave = () => setNavigation({ owner, stack: stack.slice(0, -1) });
    if (['compose', 'personal', 'visit'].includes(route.name))
      Alert.alert(
        w('Leave this form?', 'الخروج من الشاشة؟'),
        w(
          'Unsaved input will be lost. A save waiting for a result stays on this phone for the same account.',
          'البيانات غير المحفوظة هتضيع. أي طلب حفظ منتظر النتيجة هيفضل على الموبايل لنفس الحساب.',
        ),
        [
          { text: w('Stay', 'البقاء'), style: 'cancel' },
          { text: w('Leave', 'خروج'), style: 'destructive', onPress: leave },
        ],
      );
    else leave();
  };
  useEffect(() => {
    const listener = BackHandler.addEventListener('hardwareBackPress', () => {
      if (stack.length < 2) return false;
      back();
      return true;
    });
    return () => listener.remove();
  }, [navigation, owner]);
  if (!ready)
    return (
      <View style={layout.center}>
        <Busy />
      </View>
    );
  const verified = user?.emailVerified ?? session?.emailVerified;
  const { key: _routeKey, ...routeParams } = route;
  const props = { ...routeParams, navigate };
  let screen: React.ReactNode;
  switch (route.name) {
    case 'today':
      screen = <TodayScreen navigate={navigate} />;
      break;
    case 'patients':
      screen = <PatientsScreen navigate={navigate} />;
      break;
    case 'patient':
      screen = <PatientScreen {...props} />;
      break;
    case 'treatment':
      screen = <TreatmentScreen {...props} />;
      break;
    case 'record':
      screen = <TreatmentScreen {...props} record />;
      break;
    case 'medicine':
    case 'prescription':
      screen = <MedicineScreen {...props} />;
      break;
    case 'compose':
      screen = <ComposerScreen {...props} />;
      break;
    case 'personal':
      screen = <ComposerScreen {...props} personal />;
      break;
    case 'history':
      screen = <HistoryScreen {...props} />;
      break;
    case 'profile':
      screen = <ProfileScreen patientId={route.patientId} />;
      break;
    case 'settings':
      screen = <AccountScreen navigate={navigate} />;
      break;
    case 'professional':
      screen = <ProfessionalScreen navigate={navigate} />;
      break;
    case 'team':
      screen = <TeamScreen navigate={navigate} />;
      break;
    case 'patient-code':
      screen = (
        <Page>
          <PatientCodeCard />
        </Page>
      );
      break;
    case 'request':
      screen = <TeamScreen navigate={navigate} requestOnly />;
      break;
    case 'inbox':
      screen = <InboxScreen />;
      break;
    case 'box':
      screen = <SmartBoxScreen />;
      break;
    case 'visit':
    case 'visit-detail':
      screen = <VisitScreen {...props} />;
      break;
    case 'versions':
      screen = <VersionsScreen {...props} />;
      break;
    case 'help':
      screen = <HelpScreen navigate={navigate} />;
      break;
    default:
      screen = <SpaceScreen navigate={navigate} />;
  }
  const tabLabel = (name: Destination) =>
    name === 'professional'
      ? w('Doctor account', 'حساب الطبيب')
      : name === 'account'
        ? w('My space', 'حسابي')
        : name === 'patients'
          ? w('Patients', 'المرضى')
          : name === 'today'
            ? w('Today', 'النهارده')
            : name === 'inbox'
              ? w('Alerts', 'التنبيهات')
              : session?.role === 'doctor'
                ? w('Prescriptions', 'الروشتات')
                : w('My medicines', 'أدويتي');
  const tabIcon = (name: Destination): IconName =>
    name === 'professional'
      ? 'shield'
      : name === 'account'
        ? 'person'
        : name === 'patients'
          ? 'people'
          : name === 'today'
            ? 'today'
            : name === 'inbox'
              ? 'bell'
              : 'pill';
  return (
    <SafeAreaView style={layout.safe}>
      <StatusBar style="dark" />
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={layout.root}
      >
        <View style={[layout.header, { flexDirection: language === 'ar' ? 'row-reverse' : 'row' }]}>
          {session && !isRoot ? (
            <Button quiet icon="back" title={w('Back', 'رجوع')} onPress={back} />
          ) : (
            <View
              style={[layout.brand, { flexDirection: language === 'ar' ? 'row-reverse' : 'row' }]}
            >
              <Image
                source={require('./assets/dawak-icon.png')}
                style={layout.logo}
                accessible={false}
              />
              <Copy bold>{t('brand')}</Copy>
            </View>
          )}
          {session && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={w('Notifications', 'الإشعارات')}
              onPress={() => navigate('inbox')}
              style={layout.bell}
            >
              <Icon name="bell" />
            </Pressable>
          )}
        </View>
        {session && !verified && route.name !== 'professional' && (
          <View style={layout.verification}>
            <Copy muted>{t('verifyBody')}</Copy>
            <Button
              quiet
              title={t('resend')}
              disabled={busy}
              onPress={() =>
                run(async () => {
                  if (user)
                    await api.publicRequest('/auth/request-verification', { email: user.email });
                })
              }
            />
          </View>
        )}
        {!session ? (
          <AuthScreen />
        ) : (
          <>
            <View key={route.key} style={layout.content}>
              {route.patientId && route.patientId !== session.userId ? (
                <PatientAccess
                  patientId={route.patientId}
                  patientName={route.patientName}
                  onBack={() => navigate('patients')}
                >
                  {screen}
                </PatientAccess>
              ) : (
                screen
              )}
            </View>
            {isRoot && (
              <View
                style={[layout.tabs, { flexDirection: language === 'ar' ? 'row-reverse' : 'row' }]}
              >
                {roots.map((name) => (
                  <Pressable
                    key={name}
                    accessibilityRole="tab"
                    accessibilityLabel={tabLabel(name)}
                    accessibilityState={{ selected: route.name === name }}
                    onPress={() => navigate(name)}
                    style={layout.tab}
                  >
                    <View
                      style={[
                        layout.tabIcon,
                        route.name === name && { backgroundColor: palette.soft },
                      ]}
                    >
                      <Icon
                        name={tabIcon(name)}
                        color={route.name === name ? palette.accent : palette.muted}
                      />
                    </View>
                    <Text
                      style={{
                        fontFamily: font(language, route.name === name),
                        fontSize: 14,
                        color: route.name === name ? palette.accent : palette.muted,
                        textAlign: 'center',
                      }}
                    >
                      {tabLabel(name)}
                    </Text>
                  </Pressable>
                ))}
              </View>
            )}
          </>
        )}
        {['local-preview', 'preview'].includes(Constants.expoConfig?.extra?.buildChannel) && (
          <Text
            style={{
              fontFamily: font(language),
              fontSize: 11,
              textAlign: 'center',
              color: palette.muted,
              paddingVertical: 3,
            }}
          >
            {t('previewMode')}
          </Text>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
export default function App() {
  const [loaded, error] = useFonts({
    SMArabic: require('./assets/fonts/NotoSansArabicUI-Regular.ttf'),
    SMArabicBold: require('./assets/fonts/NotoSansArabicUI-Bold.ttf'),
    SMLatin: require('./assets/fonts/NotoSans-Regular.ttf'),
    SMLatinBold: require('./assets/fonts/NotoSans-Bold.ttf'),
  });
  if (error)
    return (
      <View style={layout.center}>
        <Text>
          Unable to load application fonts. Please restart. تعذّر تحميل خطوط التطبيق، أعد تشغيله.
        </Text>
      </View>
    );
  if (!loaded)
    return (
      <View style={layout.center}>
        <Image
          source={require('./assets/dawak-icon.png')}
          style={{ width: 96, height: 96, borderRadius: 24, marginBottom: 16 }}
          accessible={false}
        />
        <Text>Dawak · دواك</Text>
      </View>
    );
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
    padding: 24,
  },
  header: {
    paddingHorizontal: 18,
    minHeight: 64,
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderColor: palette.line,
    backgroundColor: palette.white,
  },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10, flexShrink: 1 },
  logo: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: palette.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bell: { minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  content: { flex: 1 },
  verification: { backgroundColor: palette.warningSoft, paddingHorizontal: 20, paddingVertical: 8 },
  tabs: {
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 6,
    borderTopWidth: 1,
    borderColor: palette.line,
    backgroundColor: palette.white,
  },
  tab: {
    flex: 1,
    minHeight: 64,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 4,
  },
  tabIcon: { borderRadius: 16, paddingHorizontal: 22, paddingVertical: 6 },
});
