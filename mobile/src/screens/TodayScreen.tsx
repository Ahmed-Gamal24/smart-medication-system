import React, { useEffect, useState } from 'react';
import { Alert, AppState, Text, View } from 'react-native';
import * as Crypto from 'expo-crypto';
import { useApp } from '../AppContext';
import { Button, Busy, Card, Copy, Page, styles, useAction, palette } from '../components/ui';
import { usePage } from '../components/usePage';
import { Paging } from '../components/Paging';
import { PatientSetup } from '../components/PatientSetup';
import { useDoseSummary } from '../components/useDoseSummary';
import type { Navigate } from '../core/navigation';
import { ApiError } from '../core/client';
import { useResource } from '../components/useResource';
import { cancelDoseReminder } from '../platform/reminders';
import { addDays, localDate } from '../core/dates';
import type {
  CaregiverRelation,
  Occurrence,
  PatientProfile,
  QueuedConfirmation,
  Treatment,
} from '../core/types';

export function TodayScreen({ navigate }: { navigate: Navigate }) {
  const { api, queue, session, user, t, language, report } = useApp();
  const { busy, run } = useAction();
  const [selected, setSelected] = useState<string | null>(null),
    [offset, setOffset] = useState(0),
    [queued, setQueued] = useState<QueuedConfirmation[]>([]);
  const [showSetup, setShowSetup] = useState(false);
  const relations = usePage<CaregiverRelation>(
    session?.role === 'caregiver' ? '/caregivers' : null,
  );
  const target = session?.role === 'patient' ? session.userId : selected;
  const profiles = useResource<PatientProfile>(target ? '/patients/by-user/' + target : null);
  const profile = profiles.data,
    timezone = profile?.timezone ?? 'Africa/Cairo';
  const today = localDate(new Date(), timezone),
    date = addDays(today, offset);
  const timezoneReady =
    !!profiles.data || (profiles.error instanceof ApiError && profiles.error.status === 404);
  const activeTreatment = useResource<Treatment[]>(
    session?.role === 'patient'
      ? `/api/treatments?patientId=${session.userId}&status=active&limit=1`
      : null,
  );
  const needsSetup =
    session?.role === 'patient' &&
    (!(user?.emailVerified ?? session.emailVerified) ||
      (timezoneReady && !profile) ||
      activeTreatment.data?.length === 0);
  const doses = useResource<Occurrence[]>(
    target && timezoneReady
      ? `/api/dose-occurrences?patientId=${target}&from=${date}&to=${date}`
      : null,
  );
  const adherence = useDoseSummary(
    target && timezoneReady ? target : null,
    addDays(today, -6),
    today,
  );
  const refreshQueue = async () => {
    if (session) setQueued(await queue.list(session.userId));
  };
  const synchronize = async () => {
    if (!session) return;
    const user = session.userId;
    await queue.flush(
      user,
      async (item) => {
        const result = await api.request(
          '/api/dose-occurrences/' + item.occurrenceId + '/confirm',
          'POST',
          item.body,
        );
        await cancelDoseReminder(item.occurrenceId).catch(() => {});
        return result;
      },
      () => api.current()?.userId === user,
    );
    if (api.current()?.userId === user) {
      await refreshQueue();
      doses.reload();
      adherence.reload();
      activeTreatment.reload();
      profiles.reload();
    }
  };
  useEffect(() => {
    refreshQueue().catch(report);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') synchronize().catch(report);
    });
    return () => subscription.remove();
  }, [session?.userId]);
  useEffect(() => {
    if (queued.some((item) => !item.failureStatus)) {
      const timer = setTimeout(() => synchronize().catch(report), 30000);
      return () => clearTimeout(timer);
    }
  }, [queued]);
  const record = (dose: Occurrence, status: 'taken' | 'skipped') =>
    run(async () => {
      if (!session) return;
      const entry: QueuedConfirmation = {
        occurrenceId: dose.id,
        body: {
          eventId: Crypto.randomUUID(),
          status,
          ...(status === 'taken' ? { takenAt: new Date().toISOString() } : {}),
        },
        createdAt: new Date().toISOString(),
      };
      await queue.enqueue(session.userId, entry);
      await refreshQueue();
      await synchronize();
    });
  const discard = (entry: QueuedConfirmation) =>
    Alert.alert(t('reviewTitle'), t('reviewBody'), [
      { text: t('cancel'), style: 'cancel' },
      {
        text: t('discard'),
        style: 'destructive',
        onPress: () =>
          run(async () => {
            if (session) {
              await queue.remove(session.userId, entry.body.eventId);
              await refreshQueue();
              doses.reload();
            }
          }),
      },
    ]);
  return (
    <Page>
      <Copy muted>
        {date} · {timezone}
      </Copy>
      <Copy heading>{t('today')}</Copy>
      {session?.role === 'patient' && (
        <>
          <View style={styles.row}>
            <Button secondary title={t('viewHistory')} onPress={() => navigate('history')} />
            <Button
              secondary
              title={t('showSetup')}
              onPress={() => setShowSetup((value) => !value)}
            />
          </View>
          {(needsSetup || showSetup) && timezoneReady && activeTreatment.data && (
            <PatientSetup
              profileReady={!!profile}
              hasTreatment={activeTreatment.data.length > 0}
              navigate={navigate}
            />
          )}
          {!!activeTreatment.error && (
            <Button secondary title={t('tryAgain')} onPress={activeTreatment.reload} />
          )}
        </>
      )}
      {session?.role === 'caregiver' && (
        <Card>
          <Copy>{t('selectPatient')}</Copy>
          {relations.data
            ?.filter((item) => item.status === 'accepted')
            .map((item) => (
              <Button
                key={item.id}
                title={item.patientName ?? item.patientUserId}
                secondary={target !== item.patientUserId}
                onPress={() => setSelected(item.patientUserId)}
              />
            ))}
          <Paging page={relations} />
          {!relations.data?.some((item) => item.status === 'accepted') && (
            <>
              <Copy muted>{t('noCaregiverPatient')}</Copy>
              <Button secondary title={t('openTeam')} onPress={() => navigate('team')} />
            </>
          )}
        </Card>
      )}
      <View style={styles.row}>
        <Button
          secondary
          title={t('previousDay')}
          disabled={offset <= -7}
          onPress={() => setOffset((value) => value - 1)}
        />
        <Button secondary title={t('today')} onPress={() => setOffset(0)} />
        <Button
          secondary
          title={t('nextDay')}
          disabled={offset >= 7}
          onPress={() => setOffset((value) => value + 1)}
        />
        <Button secondary title={t('refresh')} disabled={busy} onPress={() => run(synchronize)} />
      </View>
      {queued.length > 0 && (
        <Card style={{ backgroundColor: '#fff4de' }}>
          <Copy>
            {t('offlineTitle')} · {queued.length}
          </Copy>
          <Copy muted>{t('offlineBody')}</Copy>
          {queued.map((item) => (
            <View key={item.body.eventId} style={{ gap: 8 }}>
              <Copy muted>{new Date(item.createdAt).toLocaleString(language)}</Copy>
              {item.failureStatus ? (
                <Button secondary title={t('reviewTitle')} onPress={() => discard(item)} />
              ) : null}
            </View>
          ))}
          <Button title={t('sync')} disabled={busy} onPress={() => run(synchronize)} />
        </Card>
      )}
      {(doses.loading || profiles.loading) && <Busy />}
      {!!profiles.error &&
        !(profiles.error instanceof ApiError && profiles.error.status === 404) && (
          <Button title={t('tryAgain')} onPress={profiles.reload} />
        )}
      {doses.error ? (
        <Card>
          <Copy>{t('connection')}</Copy>
          <Button title={t('tryAgain')} onPress={doses.reload} />
        </Card>
      ) : null}
      {target && doses.data?.length === 0 && (
        <Card>
          <Copy muted>{t('noDoses')}</Copy>
          <Copy muted>{t('emptyDayBody')}</Copy>
          <Button secondary title={t('viewTreatment')} onPress={() => navigate('treatment')} />
        </Card>
      )}
      {doses.data?.map((dose) => {
        const pending = queued.some((item) => item.occurrenceId === dose.id),
          confirmable =
            session?.role === 'patient' &&
            ['pending', 'missed'].includes(dose.status) &&
            !pending &&
            new Date(dose.scheduledAt).getTime() <= Date.now() + 3600000;
        return (
          <Card key={dose.id}>
            <View style={styles.row}>
              <Text style={{ fontSize: 28, fontWeight: '700', color: palette.accent }}>
                {new Date(dose.scheduledAt).toLocaleTimeString(language, {
                  hour: '2-digit',
                  minute: '2-digit',
                  timeZone: dose.timezone,
                })}
              </Text>
              <View style={styles.badge}>
                <Text style={styles.badgeText}>{pending ? t('offlineTitle') : t(dose.status)}</Text>
              </View>
            </View>
            <Copy>{dose.drugName}</Copy>
            <Copy muted>{dose.dosage}</Copy>
            {dose.instructions && <Copy muted>{dose.instructions}</Copy>}
            {confirmable && (
              <>
                <Button
                  title={t('doseTaken')}
                  disabled={busy}
                  onPress={() => record(dose, 'taken')}
                />
                <Button
                  secondary
                  title={t('doseSkipped')}
                  disabled={busy}
                  onPress={() =>
                    Alert.alert(t('doseSkipped'), dose.drugName, [
                      { text: t('cancel'), style: 'cancel' },
                      { text: t('record'), onPress: () => record(dose, 'skipped') },
                    ])
                  }
                />
              </>
            )}
          </Card>
        );
      })}
      {!!adherence.error && (
        <Card>
          <Copy>{t('connection')}</Copy>
          <Button title={t('tryAgain')} onPress={adherence.reload} />
        </Card>
      )}
      {adherence.data && (
        <Card>
          <Copy>{t('lastWeek')}</Copy>
          <Text style={{ fontSize: 34, fontWeight: '700', color: palette.accent }}>
            {adherence.data.confirmedPercentage === null
              ? '—'
              : `${adherence.data.confirmedPercentage}%`}
          </Text>
          <Copy muted>
            {adherence.data.confirmedPercentage === null
              ? t('noAdherence')
              : t('adherence') +
                ` · ${adherence.data.taken + adherence.data.late}/${adherence.data.evaluated}`}
          </Copy>
        </Card>
      )}
    </Page>
  );
}
