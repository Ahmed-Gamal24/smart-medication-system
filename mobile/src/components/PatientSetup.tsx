import React from 'react';
import { useApp } from '../AppContext';
import type { Navigate } from '../core/navigation';
import { Button, Card, Copy } from './ui';

export function PatientSetup({
  profileReady,
  hasTreatment,
  navigate,
}: {
  profileReady: boolean;
  hasTreatment: boolean;
  navigate: Navigate;
}) {
  const { t, user, session } = useApp();
  const verified = user?.emailVerified ?? session?.emailVerified ?? false;
  return (
    <Card>
      <Copy heading>{t('getStarted')}</Copy>
      <Copy muted>{t('getStartedBody')}</Copy>
      <Copy>{`1. ${t('setupEmail')}${verified ? ' · ' + t('stepComplete') : ''}`}</Copy>
      {!verified && (
        <Button secondary title={t('openAccount')} onPress={() => navigate('account')} />
      )}
      <Copy>{`2. ${t('setupProfile')}${profileReady ? ' · ' + t('stepComplete') : ''}`}</Copy>
      {!profileReady && <Button title={t('setup')} onPress={() => navigate('account')} />}
      <Copy>{`3. ${t('setupTreatment')}${hasTreatment ? ' · ' + t('stepComplete') : ''}`}</Copy>
      <Copy muted>{t('setupTreatmentBody')}</Copy>
      <Button
        secondary
        title={t(hasTreatment ? 'viewTreatment' : 'openTeam')}
        onPress={() => navigate(hasTreatment ? 'treatment' : 'team')}
      />
      <Copy>{t('setupOptional')}</Copy>
      <Copy muted>{t('setupOptionalBody')}</Copy>
      <Button secondary title={t('openAccount')} onPress={() => navigate('account')} />
      <Button secondary title={t('pairBox')} onPress={() => navigate('box')} />
    </Card>
  );
}
