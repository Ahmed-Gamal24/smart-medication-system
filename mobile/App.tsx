import React from 'react';
import { Image, Text, View, StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useFonts } from 'expo-font';
import { AppProvider } from './src/AppContext';
import { AppShell } from './src/application/AppShell';
import { palette } from './src/design/theme';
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
