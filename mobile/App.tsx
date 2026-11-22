import React, { useEffect } from 'react';
import * as SplashScreen from 'expo-splash-screen';
import { BrandLoading } from './src/components/BrandLoading';
import { Text, View, StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useFonts } from 'expo-font';
import { AppProvider } from './src/AppContext';
import { AppShell } from './src/application/AppShell';
import { palette } from './src/design/theme';
// Keep the native brand visible until fonts are ready; never wait on an API response.
void SplashScreen.preventAutoHideAsync().catch(() => {});
export default function App() {
  const [loaded, error] = useFonts({
    SMArabic: require('./assets/fonts/NotoSansArabicUI-Regular.ttf'),
    SMArabicBold: require('./assets/fonts/NotoSansArabicUI-Bold.ttf'),
    SMLatin: require('./assets/fonts/NotoSans-Regular.ttf'),
    SMLatinBold: require('./assets/fonts/NotoSans-Bold.ttf'),
  });
  useEffect(() => {
    if (loaded || error) void SplashScreen.hideAsync().catch(() => {});
  }, [loaded, error]);
  if (error)
    return (
      <View style={layout.center}>
        <Text>
          Unable to load application fonts. Please restart. تعذّر تحميل خطوط التطبيق، أعد تشغيله.
        </Text>
      </View>
    );
  if (!loaded) return <BrandLoading />;
  return (
    <SafeAreaProvider>
      <AppProvider>
        <AppShell />
      </AppProvider>
    </SafeAreaProvider>
  );
}
const layout = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.paper,
    padding: 24,
  },
});
