import { UserFacingError } from '../core/client';
import React, { useState } from 'react';
import { Alert, Share, Switch, View } from 'react-native';
import { useApp } from '../AppContext';
import { Button, Busy, Card, Copy, Field, Page, styles, useAction } from '../components/ui';
import { usePage } from '../components/usePage';
import { Paging } from '../components/Paging';
import type { CaregiverRelation, ClinicalRelation } from '../core/types';

export function TeamScreen() {
  const { api, session, t } = useApp(),
    { busy, run } = useAction();
  const [patientId, setPatient] = useState('');
  const clinical = usePage<ClinicalRelation>('/api/doctor-patient-relations');
  const caregivers = usePage<CaregiverRelation>(session?.role !== 'doctor' ? '/caregivers' : null);
  const respond = (id: string, status: string) =>
    run(async () => {
      await api.request('/api/doctor-patient-relations/' + id, 'PUT', { status });
      clinical.reload();
    });
  const caregiverRespond = (
    item: CaregiverRelation,
    status: string,
    alerts = item.canReceiveAlerts,
  ) =>
    run(async () => {
      await api.request('/caregivers/' + item.id, 'PUT', {
        patientUserId: item.patientUserId,
        caregiverUserId: item.caregiverUserId,
        relationType: item.relationType ?? 'family',
        status,
        canReceiveAlerts: alerts,
      });
      caregivers.reload();
    });
  const request = () =>
    run(async () => {
      if (!/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(patientId.trim()))
        throw new UserFacingError(t('invalidPatientId'));
      if (session?.role === 'doctor') {
        await api.request('/api/doctor-patient-relations', 'POST', { patientId: patientId.trim() });
        clinical.reload();
      } else {
        await api.request('/caregivers', 'POST', {
          patientUserId: patientId.trim(),
          caregiverUserId: session?.userId,
          relationType: 'family',
          status: 'pending',
          canReceiveAlerts: false,
        });
        caregivers.reload();
      }
      setPatient('');
      Alert.alert(t('done'));
    });
  return (
    <Page>
      <Copy heading>{t('team')}</Copy>
      <Card>
        <Copy muted>{t('yourId')}</Copy>
        <Copy>{session?.userId}</Copy>
        {session?.role === 'patient' && (
          <>
            <Copy muted>{t('sharePatientBody')}</Copy>
            <Button
              secondary
              title={t('sharePatientId')}
              disabled={busy}
              onPress={() =>
                run(async () => {
                  await Share.share({
                    message: t('sharePatientMessage') + '\n\n' + session.userId,
                  });
                })
              }
            />
          </>
        )}
      </Card>
      {(session?.role === 'caregiver' || session?.role === 'doctor') && (
        <Card>
          <Copy>{t('request')}</Copy>
          <Field label={t('patientId')} value={patientId} onChangeText={setPatient} />
          <Button title={t('request')} onPress={request} disabled={busy} />
        </Card>
      )}
      {(clinical.loading || caregivers.loading) && <Busy />}
      {clinical.error || caregivers.error ? (
        <Button
          secondary
          title={t('tryAgain')}
          onPress={() => {
            clinical.reload();
            caregivers.reload();
          }}
        />
      ) : null}
      <Copy>{t('consent')}</Copy>
      {clinical.data?.map((item) => (
        <Card key={item.id}>
          <Copy>{session?.role === 'doctor' ? item.patientName : item.doctorName}</Copy>
          <Copy muted>{item.status}</Copy>
          {session?.role === 'patient' && item.status === 'pending' && (
            <View style={styles.row}>
              <Button
                title={t('accept')}
                onPress={() => respond(item.id, 'accepted')}
                disabled={busy}
              />
              <Button
                secondary
                title={t('reject')}
                onPress={() => respond(item.id, 'rejected')}
                disabled={busy}
              />
            </View>
          )}
          {session?.role === 'patient' && item.status === 'accepted' && (
            <Button
              secondary
              title={t('revoke')}
              onPress={() => respond(item.id, 'revoked')}
              disabled={busy}
            />
          )}
        </Card>
      ))}
      <Paging page={clinical} />
      {caregivers.data?.map((item) => (
        <Card key={item.id}>
          <Copy>
            {session?.role === 'patient'
              ? (item.caregiverName ?? item.caregiverUserId)
              : (item.patientName ?? item.patientUserId)}
          </Copy>
          <Copy muted>{item.status}</Copy>
          {session?.role === 'patient' && item.status === 'pending' && (
            <View style={styles.row}>
              <Button
                title={t('accept')}
                onPress={() => caregiverRespond(item, 'accepted', false)}
                disabled={busy}
              />
              <Button
                secondary
                title={t('reject')}
                onPress={() => caregiverRespond(item, 'rejected', false)}
                disabled={busy}
              />
            </View>
          )}
          {session?.role === 'patient' && item.status === 'accepted' && (
            <>
              <Copy muted>{t('alertsBody')}</Copy>
              <Switch
                accessibilityLabel={t('alerts')}
                value={item.canReceiveAlerts}
                disabled={busy}
                onValueChange={(value) => caregiverRespond(item, 'accepted', value)}
              />
              <Button
                secondary
                title={t('revoke')}
                onPress={() => caregiverRespond(item, 'revoked', false)}
                disabled={busy}
              />
            </>
          )}
          {session?.role === 'caregiver' && (
            <Button
              secondary
              title={t('revoke')}
              onPress={() =>
                run(async () => {
                  await api.request('/caregivers/' + item.id, 'DELETE');
                  caregivers.reload();
                })
              }
              disabled={busy}
            />
          )}
        </Card>
      ))}
      <Paging page={caregivers} />
      {clinical.data?.length === 0 && (caregivers.data?.length ?? 0) === 0 && (
        <Copy muted>{t('noRelations')}</Copy>
      )}
    </Page>
  );
}
