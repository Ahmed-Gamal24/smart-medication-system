import React, { useRef } from 'react';
import { View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useApp } from '../AppContext';
import { parsePatientCode } from '../core/patientCode';
import { UserFacingError } from '../core/client';
import { Button, Card, Copy, Notice, useAction, useWords } from './ui';

export function PatientScanner({
  onScanned,
  onCancel,
}: {
  onScanned: (id: string) => void;
  onCancel: () => void;
}) {
  const { t } = useApp(),
    w = useWords(),
    [permission, requestPermission] = useCameraPermissions();
  const { run, busy } = useAction();
  const latched = useRef(false);
  const [invalid, setInvalid] = React.useState(false);
  return (
    <Card>
      <Copy bold>{w('Scan the patient’s QR', 'مسح رمز المريض')}</Copy>
      <Copy muted>
        {w('Ask them to open My QR in Dawak.', 'اطلب منه يفتح «رمز المشاركة» في دواك.')}
      </Copy>
      {permission?.granted ? (
        <View style={{ height: 280, overflow: 'hidden', borderRadius: 18 }}>
          <CameraView
            style={{ flex: 1 }}
            facing="back"
            barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
            onBarcodeScanned={({ data }) => {
              if (latched.current) return;
              latched.current = true;
              const id = parsePatientCode(data);
              if (id) onScanned(id);
              else setInvalid(true);
            }}
          />
        </View>
      ) : (
        <>
          <Notice>
            {w('Camera access is used only while scanning.', 'الكاميرا بتُستخدم أثناء المسح فقط.')}
          </Notice>
          <Button
            title={w('Allow camera access', 'السماح بالكاميرا')}
            disabled={busy}
            onPress={() =>
              run(async () => {
                const result = await requestPermission();
                if (!result.granted) throw new UserFacingError(t('cameraDenied'));
              })
            }
          />
        </>
      )}
      {invalid && (
        <>
          <Notice>
            {w(
              'This is not a patient sharing QR. Try again or enter the ID.',
              'ده مش رمز مشاركة مريض. جرّب تاني أو أدخل المعرّف.',
            )}
          </Notice>
          <Button
            secondary
            title={w('Scan again', 'إعادة المسح')}
            onPress={() => {
              setInvalid(false);
              latched.current = false;
            }}
          />
        </>
      )}
      <Button secondary title={w('Back', 'رجوع')} onPress={onCancel} />
    </Card>
  );
}
