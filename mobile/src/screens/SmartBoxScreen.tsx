import { UserFacingError } from '../core/client';
import React, { useRef, useState } from 'react';
import { Alert, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useApp } from '../AppContext';
import { Button, Busy, Card, Copy, Field, Page, styles, useAction } from '../components/ui';
import { Paging } from '../components/Paging';
import { usePage } from '../components/usePage';
import { useResource } from '../components/useResource';
import type { SmartBox, Pairing, Compartment, Treatment } from '../core/types';
export function SmartBoxScreen() {
  const { api, t, language } = useApp(),
    { busy, run } = useAction();
  const [ticket, setTicket] = useState(''),
    [name, setName] = useState(''),
    [scanning, setScanning] = useState(false),
    [permission, requestPermission] = useCameraPermissions(),
    [selected, setSelected] = useState<SmartBox | null>(null),
    [slot, setSlot] = useState<number | null>(null);
  const scanned = useRef(false);
  const boxes = usePage<SmartBox>('/api/smart-boxes');
  const details = useResource<Pairing>(
    selected?.paired ? '/api/device-pairing/' + selected.id : null,
  );
  const compartments = useResource<Compartment[]>(
    selected?.paired ? '/api/box-compartments?boxId=' + selected.id + '&limit=100' : null,
  );
  const treatments = usePage<Treatment>(slot !== null ? '/api/treatments?status=active' : null);
  const claim = () =>
    run(async () => {
      if (!/^[A-Za-z0-9_-]{22}$/.test(ticket.trim())) throw new UserFacingError(t('invalidTicket'));
      await api.request('/api/device-pairing/claim', 'POST', {
        ticket: ticket.trim(),
        deviceName: name.trim() || null,
      });
      setTicket('');
      setName('');
      boxes.reload();
      Alert.alert(t('done'));
    });
  const scan = () =>
    run(async () => {
      const granted = permission?.granted || (await requestPermission()).granted;
      if (!granted) throw new UserFacingError(t('cameraDenied'));
      scanned.current = false;
      setScanning(true);
    });
  const assign = (medicationId: string | null) =>
    run(async () => {
      if (!selected || slot === null) return;
      const existing = compartments.data?.find((c) => c.compartmentNumber === slot);
      await api.request(
        '/api/box-compartments' + (existing ? '/' + existing.id : ''),
        existing ? 'PUT' : 'POST',
        {
          boxId: selected.id,
          medicationId,
          compartmentNumber: slot,
          locked: existing?.locked ?? true,
        },
      );
      setSlot(null);
      compartments.reload();
      Alert.alert(t('done'));
    });
  const unpair = () =>
    Alert.alert(t('unpairBox'), t('unpairBody'), [
      { text: t('cancel'), style: 'cancel' },
      {
        text: t('unpairBox'),
        style: 'destructive',
        onPress: () =>
          run(async () => {
            if (!selected) return;
            await api.request('/api/device-pairing/' + selected.id, 'DELETE');
            setSelected(null);
            setSlot(null);
            boxes.reload();
          }),
      },
    ]);
  return (
    <Page>
      <Copy heading>{t('box')}</Copy>
      <Card>
        <Copy>{t('pairBox')}</Copy>
        <Copy muted>{t('pairBody')}</Copy>
        {scanning ? (
          <>
            <CameraView
              style={{ height: 260 }}
              facing="back"
              barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
              onBarcodeScanned={({ data }) => {
                if (scanned.current) return;
                scanned.current = true;
                setScanning(false);
                if (/^[A-Za-z0-9_-]{22}$/.test(data)) {
                  setTicket(data);
                } else Alert.alert(t('invalidTicket'));
              }}
            />
            <Button secondary title={t('cancel')} onPress={() => setScanning(false)} />
          </>
        ) : (
          <Button secondary title={t('scanTicket')} onPress={scan} disabled={busy} />
        )}
        <Field
          label={t('pairingTicket')}
          value={ticket}
          onChangeText={setTicket}
          maxLength={22}
          autoComplete="off"
        />
        <Field label={t('deviceName')} value={name} onChangeText={setName} maxLength={255} />
        <Button title={t('pairBox')} onPress={claim} disabled={busy || !ticket} />
      </Card>
      <Button
        secondary
        title={t('refresh')}
        onPress={() => {
          boxes.reload();
          details.reload();
          compartments.reload();
        }}
      />
      {boxes.loading && <Busy />}
      {!!boxes.error && <Copy>{t('connection')}</Copy>}
      {boxes.data?.map((box) => (
        <Card key={box.id}>
          <Copy>{box.deviceName || box.deviceSerialNumber}</Copy>
          <Copy muted>
            {box.paired ? (box.online ? t('online') : t('offline')) : t('unpaired')}
          </Copy>
          {box.paired && (
            <Button
              secondary
              title={t('configureBox')}
              onPress={() => {
                setSelected(box);
                setSlot(null);
              }}
            />
          )}
        </Card>
      ))}
      <Paging page={boxes} />
      {selected && (
        <Card>
          <Copy>{selected.deviceName || selected.deviceSerialNumber}</Copy>
          <Copy muted>{t('slotBody')}</Copy>
          {(details.loading || compartments.loading) && <Busy />}
          {(!!details.error || !!compartments.error) && <Copy>{t('connection')}</Copy>}
          {details.data &&
            compartments.data &&
            Array.from({ length: details.data.slotCount }, (_, index) => index + 1).map(
              (position) => {
                const configured = compartments.data?.find((c) => c.compartmentNumber === position);
                return (
                  <View key={position} style={{ gap: 8 }}>
                    <Copy>
                      {t('slot')} {position}
                      {configured?.medicationId
                        ? ' · ' +
                          (configured.drugName ?? t('assigned')) +
                          (configured.dosage ? ' · ' + configured.dosage : '')
                        : ' · ' + t('emptySlot')}
                    </Copy>
                    <Button
                      secondary
                      title={t('assignMedication')}
                      disabled={busy}
                      onPress={() => setSlot(position)}
                    />
                    {!!configured?.medicationId && slot === position && (
                      <Button
                        secondary
                        title={t('clearSlot')}
                        disabled={busy}
                        onPress={() => assign(null)}
                      />
                    )}
                  </View>
                );
              },
            )}
          {slot !== null && (
            <Card>
              <Copy>
                {t('assignMedication')} · {slot}
              </Copy>
              {treatments.loading && <Busy />}
              {!!treatments.error && <Button title={t('tryAgain')} onPress={treatments.reload} />}
              {treatments.data?.flatMap((rx) =>
                rx.medications
                  .filter((m) => m.assignable)
                  .map((m) => (
                    <Button
                      key={m.id}
                      title={m.drugName + ' · ' + m.dosage}
                      secondary
                      disabled={busy}
                      onPress={() => assign(m.id)}
                    />
                  )),
              )}
              <Paging page={treatments} />
              <Button secondary title={t('cancel')} onPress={() => setSlot(null)} />
            </Card>
          )}
          <Copy muted>
            {language === 'ar'
              ? 'فتح العلبة لا يؤكد تناول الجرعة. استخدم التأكيد بعد تناولها.'
              : 'Opening the box does not confirm a dose was taken. Confirm only after taking it.'}
          </Copy>
          <Button secondary title={t('unpairBox')} onPress={unpair} disabled={busy} />
        </Card>
      )}
    </Page>
  );
}
