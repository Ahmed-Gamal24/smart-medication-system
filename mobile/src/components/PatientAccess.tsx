import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useApp } from '../AppContext';
import { Busy, Button, Copy, Empty, Page, palette, useWords } from './ui';
import { useResource } from './useResource';
import { ApiError } from '../core/client';
import type { PatientProfile } from '../core/types';
export function PatientAccess({
  patientId,
  patientName,
  children,
  onBack,
}: {
  patientId: string;
  patientName?: string;
  children: React.ReactNode;
  onBack: () => void;
}) {
  const { t } = useApp(),
    w = useWords();
  const access = useResource<PatientProfile>('/patients/by-user/' + patientId);
  const valid = !!access.data || (access.error instanceof ApiError && access.error.status === 404);
  const denied = access.error instanceof ApiError && [401, 403].includes(access.error.status);
  const [admitted, setAdmitted] = useState(false);
  useEffect(() => {
    if (valid) setAdmitted(true);
    else if (denied) setAdmitted(false);
  }, [valid, denied]);
  return (
    <View style={{ flex: 1 }}>
      {(valid || (admitted && !denied)) && (
        <View style={{ flex: 1, display: valid ? 'flex' : 'none' }}>
          {patientName && (
            <View
              style={{ paddingHorizontal: 22, paddingVertical: 9, backgroundColor: palette.soft }}
            >
              <Copy bold>{patientName}</Copy>
            </View>
          )}
          {children}
        </View>
      )}
      {access.loading && (
        <Page>
          <Busy />
        </Page>
      )}
      {!access.loading && !valid && (
        <Page>
          <Empty
            title={
              denied
                ? w('Sharing is no longer available', 'المشاركة لم تعد متاحة')
                : t('connection')
            }
            body={w(
              'The patient record is hidden until access can be verified.',
              'سجل المريض مخفي لحد ما نتأكد من صلاحية الوصول.',
            )}
            action={t('tryAgain')}
            onPress={access.reload}
          />
          <Button secondary title={w('Back to patients', 'العودة للمرضى')} onPress={onBack} />
        </Page>
      )}
    </View>
  );
}
