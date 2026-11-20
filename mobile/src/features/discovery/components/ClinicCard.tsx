import React from 'react';
import { Linking, View } from 'react-native';
import { useApp } from '../../../AppContext';
import { Button, Card, Copy, useAction, useWords } from '../../../components/ui';
import { displayTime } from '../../../core/time';
import { directionsURL, phoneURL } from '../model';
import type { Clinic } from '../types';
export function ClinicCard({ clinic, selected = false }: { clinic: Clinic; selected?: boolean }) {
  const { language } = useApp(),
    w = useWords(),
    { run, busy } = useAction();
  return (
    <Card>
      {selected && <Copy bold>{w('Selected clinic', 'العيادة المختارة')}</Copy>}
      <Copy bold>{clinic.name}</Copy>
      <Copy>{clinic.area}</Copy>
      <Copy muted>{clinic.address}</Copy>
      <Copy muted>
        {w('Clinic hours', 'مواعيد العيادة')} · {clinic.timezone}
      </Copy>
      {clinic.hours.map((hour) => (
        <View key={hour.day} style={{ gap: 4 }}>
          <Copy>
            {new Intl.DateTimeFormat(language, { weekday: 'long', timeZone: 'UTC' }).format(
              new Date(Date.UTC(2024, 0, hour.day)),
            )}{' '}
            · {displayTime(hour.from, language)} — {displayTime(hour.to, language)}
            {hour.to < hour.from ? w(' (next day)', ' (اليوم التالي)') : ''}
          </Copy>
        </View>
      ))}
      <Copy muted>
        {w(
          'Confirm availability with the clinic before visiting.',
          'اتصل بالعيادة لتأكيد المواعيد قبل الزيارة.',
        )}
      </Copy>
      <Button
        icon="phone"
        secondary
        title={w('Call clinic', 'اتصال بالعيادة')}
        disabled={busy}
        onPress={() =>
          run(async () => {
            await Linking.openURL(phoneURL(clinic.phone));
          })
        }
      />
      <Button
        icon="pin"
        secondary
        title={w('Directions', 'الاتجاهات')}
        disabled={busy}
        onPress={() =>
          run(async () => {
            await Linking.openURL(directionsURL(clinic));
          })
        }
      />
    </Card>
  );
}
