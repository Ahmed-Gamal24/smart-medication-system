import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Linking, View } from 'react-native';
import { Button, Copy, palette, useWords } from '../../../components/ui';
import { mapDocument, mapMessage, type MapProps } from '../map/document';
export function ClinicMap({ pins, selected, onSelect, onPick }: MapProps) {
  const frame = useRef<HTMLIFrameElement>(null),
    w = useWords(),
    [failed, setFailed] = useState(false);
  const html = useMemo(
    () => mapDocument(pins, selected, !!onPick),
    [JSON.stringify(pins), !!onPick],
  );
  useEffect(() => {
    const receive = (event: MessageEvent) => {
      if (event.source !== frame.current?.contentWindow || typeof event.data !== 'string') return;
      const value = mapMessage(event.data, pins);
      if (value?.type === 'select') onSelect?.(value.id);
      if (value?.type === 'pick') onPick?.(value);
      if (value?.type === 'tile-error') setFailed(true);
    };
    window.addEventListener('message', receive);
    return () => window.removeEventListener('message', receive);
  }, [pins, onSelect, onPick]);
  return (
    <View style={{ gap: 8 }}>
      {React.createElement('iframe', {
        ref: frame,
        title: w('Clinic map', 'خريطة العيادات'),
        srcDoc: html,
        sandbox: 'allow-scripts',
        style: {
          width: '100%',
          height: 340,
          border: '1px solid ' + palette.line,
          borderRadius: 18,
        },
      })}
      <Copy muted>© OpenStreetMap contributors</Copy>
      <Button
        quiet
        title={w('Map attribution and licence', 'مصدر الخريطة والترخيص')}
        onPress={() => Linking.openURL('https://www.openstreetmap.org/copyright')}
      />
      {failed && (
        <Copy muted>
          {w(
            'Map unavailable. Use clinic addresses and the list.',
            'الخريطة غير متاحة. استخدم العناوين والقائمة.',
          )}
        </Copy>
      )}
    </View>
  );
}
