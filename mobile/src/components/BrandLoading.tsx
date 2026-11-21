import React from 'react';
import { Image, Text, View } from 'react-native';
/** Also used while secure storage/session initialization completes. No artificial delay. */
export function BrandLoading({ fontsReady = false }: { fontsReady?: boolean }) {
  return (
    <View
      style={{
        flex: 1,
        backgroundColor: '#0b6354',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 24,
        gap: 12,
      }}
    >
      <Image
        source={require('../../assets/dawak-splash.png')}
        style={{ width: 180, height: 180 }}
        accessible={false}
      />
      <Text
        style={{
          color: '#f7f8f3',
          fontSize: 36,
          fontFamily: fontsReady ? 'SMArabicBold' : undefined,
        }}
      >
        دواك
      </Text>
      <Text
        style={{ color: '#f7f8f3', fontSize: 18, fontFamily: fontsReady ? 'SMArabic' : undefined }}
      >
        دواؤك، في ميعاده
      </Text>
    </View>
  );
}
