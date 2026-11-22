import React, { useMemo, useState } from 'react';
import { Linking, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { Copy, Button, palette, useWords } from '../../../components/ui';
import { mapDocument, mapMessage, type MapProps } from '../map/document';
export function ClinicMap({ pins, selected, onSelect, onPick }: MapProps) {
  const w = useWords(),
    [failed, setFailed] = useState(false);
  // Re-rendering selection must not reset the viewport after a pin tap.
  const html = useMemo(
    () => mapDocument(pins, selected, !!onPick),
    [JSON.stringify(pins), !!onPick],
  );
  return (
    <View style={{ gap: 8 }}>
      <View
        style={{
          height: 340,
          borderRadius: 18,
          overflow: 'hidden',
          borderWidth: 1,
          borderColor: palette.line,
        }}
      >
        <WebView
          source={{ html }}
          originWhitelist={['about:blank']}
          userAgent="Dawak/0.5 (clinic-directory)"
          javaScriptEnabled
          domStorageEnabled={false}
          cacheEnabled
          geolocationEnabled={false}
          allowFileAccess={false}
          mixedContentMode="never"
          setSupportMultipleWindows={false}
          onShouldStartLoadWithRequest={(request) => request.url === 'about:blank'}
          onError={() => setFailed(true)}
          onMessage={(event) => {
            const value = mapMessage(event.nativeEvent.data, pins);
            if (value?.type === 'select') onSelect?.(value.id);
            if (value?.type === 'pick') onPick?.(value);
            if (value?.type === 'tile-error') setFailed(true);
          }}
        />
      </View>
      <Copy muted>
        {w('Map data © OpenStreetMap contributors', 'بيانات الخريطة © مساهمو OpenStreetMap')}
      </Copy>
      <Button
        quiet
        title={w('Map attribution and licence', 'مصدر الخريطة والترخيص')}
        onPress={() => Linking.openURL('https://www.openstreetmap.org/copyright')}
      />
      {failed && (
        <Copy muted>
          {w(
            'Map unavailable. You can use clinic addresses and the list.',
            'الخريطة غير متاحة. يمكنك استخدام العناوين والقائمة.',
          )}
        </Copy>
      )}
    </View>
  );
}
