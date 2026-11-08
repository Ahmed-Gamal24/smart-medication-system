import React, { useState } from 'react';
import { Share, View, useWindowDimensions } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { useApp } from '../AppContext';
import { patientCode } from '../core/patientCode';
import { Button, Card, Copy, Notice, useAction, useWords } from './ui';

export function PatientCodeCard() {
  const { session, user, t } = useApp(),
    w = useWords(),
    { busy, run } = useAction();
  const { width } = useWindowDimensions();
  const [failed, setFailed] = useState(false),
    [showId, setShowId] = useState(false);
  if (session?.role !== 'patient') return null;
  return (
    <Card>
      <Copy heading>{w('My sharing QR', 'رمز المشاركة الخاص بي')}</Copy>
      <Copy muted>
        {w('Let your doctor or caregiver scan this code.', 'خلّي الطبيب أو المرافق يمسح الرمز ده.')}
      </Copy>
      {user?.fullName && <Copy bold>{user.fullName}</Copy>}
      {!failed ? (
        <View
          style={{
            alignItems: 'center',
            paddingVertical: 12,
            backgroundColor: '#fff',
            borderRadius: 16,
          }}
        >
          <QRCode
            value={patientCode(session.userId)}
            size={Math.max(140, Math.min(232, width - 124))}
            quietZone={16}
            color="#102038"
            backgroundColor="#ffffff"
            ecl="M"
            onError={() => setFailed(true)}
          />
        </View>
      ) : (
        <Notice>
          {w(
            'The QR could not be displayed. Share your ID below.',
            'تعذّر عرض الرمز. تقدر تشارك معرّفك من الزر التالي.',
          )}
        </Notice>
      )}
      <Notice>
        {w(
          'They will send a request. Your record stays private until you accept.',
          'هيتبعت لك طلب مشاركة. سجلك يفضل خاص لحد ما توافق.',
        )}
      </Notice>
      <Button
        secondary
        icon="share"
        title={w('Share my ID instead', 'مشاركة المعرّف بدلًا من المسح')}
        disabled={busy}
        onPress={() =>
          run(async () => {
            await Share.share({ message: t('sharePatientMessage') + '\n\n' + session.userId });
          })
        }
      />
      <Button
        quiet
        title={showId ? w('Hide my ID', 'إخفاء المعرّف') : w('Show my ID', 'عرض المعرّف')}
        expanded={showId}
        onPress={() => setShowId(!showId)}
      />
      {showId && (
        <Copy selectable style={{ writingDirection: 'ltr', textAlign: 'center', fontSize: 15 }}>
          {session.userId}
        </Copy>
      )}
    </Card>
  );
}
