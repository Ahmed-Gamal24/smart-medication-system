import { AppUpdateNotice } from '../features/updates/AppUpdateNotice';
import { NotificationNavigation } from './NotificationNavigation';
import { useResource } from '../components/useResource';
import { AppState } from 'react-native';
import { BrandLoading } from '../components/BrandLoading';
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
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useApp } from '../AppContext';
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
} from '../components/ui';
import { Icon, type IconName } from '../design/icons';
import { AuthScreen } from '../screens/AuthScreen';
import { TodayScreen } from '../screens/TodayScreen';
import { TreatmentScreen } from '../screens/TreatmentScreen';
import { TeamScreen } from '../screens/TeamScreen';
import { InboxScreen } from '../screens/InboxScreen';
import { SmartBoxScreen } from '../screens/SmartBoxScreen';
import { AccountScreen } from '../screens/AccountScreen';
import { HistoryScreen } from '../screens/HistoryScreen';
import { SpaceScreen } from '../screens/SpaceScreen';
import { PatientsScreen } from '../screens/PatientsScreen';
import { PatientScreen } from '../screens/PatientScreen';
import { ProfileScreen } from '../screens/ProfileScreen';
import { MedicineScreen } from '../screens/MedicineScreen';
import { ComposerScreen } from '../screens/ComposerScreen';
import { VisitScreen } from '../screens/VisitScreen';
import { VersionsScreen } from '../screens/VersionsScreen';
import { ProfessionalScreen } from '../screens/ProfessionalScreen';
import { DirectoryScreen } from '../features/discovery/screens/DirectoryScreen';
import { PublicDoctorScreen } from '../features/discovery/screens/PublicDoctorScreen';
import { PracticeScreen } from '../features/discovery/screens/PracticeScreen';
import { ClinicEditorScreen } from '../features/discovery/screens/ClinicEditorScreen';
import { HelpScreen } from '../screens/HelpScreen';
import { PatientCodeCard } from '../components/PatientCodeCard';
import {
  rootDestinations,
  navigationStep,
  type Destination,
  type Navigate,
  type Route,
} from '../core/navigation';
import { PatientAccess } from '../components/PatientAccess';
export function AppShell() {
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
    if (['compose', 'personal', 'visit', 'clinic-edit'].includes(route.name))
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
  const [requestRevision, setRequestRevision] = useState(0);
  const pendingRequests = useResource<{ count: number; latestId: string | null }>(
    ready && session?.role === 'patient' ? '/api/doctor-patient-relations/pending' : null,
    requestRevision,
  );
  useEffect(() => {
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') setRequestRevision((n) => n + 1);
    }, 20000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (session && !session.reauthenticationRequired && route.name === 'reauthenticate')
      setNavigation({
        owner,
        stack: [{ name: roots[0], key: owner + ':signed-in:' + ++serial.current }],
      });
  }, [owner, session?.reauthenticationRequired, route.name]);
  if (!ready) return <BrandLoading fontsReady />;
  const verified = user?.emailVerified ?? session?.emailVerified;
  const { key: _routeKey, ...routeParams } = route;
  const props = { ...routeParams, navigate };
  let screen: React.ReactNode;
  switch (route.name) {
    case 'reauthenticate':
      screen = <AuthScreen />;
      break;
    case 'discover':
      screen = <DirectoryScreen navigate={navigate} />;
      break;
    case 'doctor-public':
      screen = <PublicDoctorScreen {...props} />;
      break;
    case 'clinics':
      screen = <PracticeScreen navigate={navigate} />;
      break;
    case 'clinic-edit':
      screen = (
        <ClinicEditorScreen
          {...props}
          onDone={() => setNavigation({ owner, stack: stack.slice(0, -1) })}
        />
      );
      break;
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
      screen = <TeamScreen navigate={navigate} relationId={route.relationId} />;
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
      screen = <InboxScreen navigate={navigate} />;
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
    name === 'discover'
      ? w('Find a doctor', 'ابحث عن طبيب')
      : name === 'professional'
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
    name === 'discover'
      ? 'pin'
      : name === 'professional'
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
      <NotificationNavigation navigate={navigate} />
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
                source={require('../../assets/dawak-icon.png')}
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
              <AppUpdateNotice />
        {!!pendingRequests.data?.count && <Copy bold>{pendingRequests.data.count}</Copy>}
            </Pressable>
          )}
        </View>
        <AppUpdateNotice />
        {!!pendingRequests.data?.count && route.name !== 'team' && (
          <View style={layout.verification}>
            <Button
              quiet
              icon="people"
              title={
                w('Doctor access requests', 'طلبات مشاركة من أطباء') +
                ' (' +
                pendingRequests.data.count +
                ')'
              }
              onPress={() =>
                navigate('team', { relationId: pendingRequests.data?.latestId || undefined })
              }
            />
          </View>
        )}
        {session?.reauthenticationRequired && route.name !== 'reauthenticate' && (
          <View style={layout.verification}>
            <Copy>
              {w(
                'Saved patient records and local alarms remain available. Sign in again to synchronize.',
                'سجلك المحفوظ والمنبهات المحلية متاحين. سجّل الدخول مجددًا لاستئناف المزامنة.',
              )}
            </Copy>
            <Button
              quiet
              title={w('Sign in again', 'تسجيل الدخول مجددًا')}
              onPress={() => navigate('reauthenticate')}
            />
          </View>
        )}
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
  tabIcon: { borderRadius: 16, paddingHorizontal: 16, paddingVertical: 6 },
});
