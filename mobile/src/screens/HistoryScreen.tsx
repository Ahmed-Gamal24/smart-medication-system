import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { useApp } from '../AppContext';
import { Button, Busy, Card, Choices, Copy, Page, palette, styles } from '../components/ui';
import { useResource } from '../components/useResource';
import { useDoseSummary } from '../components/useDoseSummary';
import { ApiError } from '../core/client';
import { displayDate, localDate } from '../core/dates';
import { doseFilters, filterHistory, historyWindow, type DoseFilter } from '../core/history';
import type { Navigate } from '../core/navigation';
import type { Occurrence, PatientProfile } from '../core/types';

export function HistoryScreen({ navigate }: { navigate: Navigate }) {
  const { session, t, language } = useApp();
  const [page, setPage] = useState(0),
    [selected, setSelected] = useState(''),
    [filter, setFilter] = useState<DoseFilter>('all');
  const target = session?.role === 'patient' ? session.userId : null;
  const profile = useResource<PatientProfile>(target ? '/patients/by-user/' + target : null);
  const timezone = profile.data?.timezone ?? 'Africa/Cairo';
  const ready =
    !!profile.data || (profile.error instanceof ApiError && profile.error.status === 404);
  const window = historyWindow(localDate(new Date(), timezone), page);
  const date = window.days.includes(selected) ? selected : window.to;
  const summary = useDoseSummary(target && ready ? target : null, window.from, window.to);
  const day = useResource<Occurrence[]>(
    target && ready ? `/api/dose-occurrences?patientId=${target}&from=${date}&to=${date}` : null,
    summary.revision,
  );
  const visible = filterHistory(day.data ?? [], filter);
  const refresh = () => {
    profile.reload();
    summary.reload();
  };
  const move = (next: number) => {
    setPage(next);
    setSelected('');
  };
  return (
    <Page>
      <Button secondary title={t('backToToday')} onPress={() => navigate('today')} />
      <Copy heading>{t('history')}</Copy>
      <Copy muted>{t('historyBody')}</Copy>
      <Copy muted>{t('historySyncNote')}</Copy>
      <Copy>
        {displayDate(window.from, language)} — {displayDate(window.to, language)}
      </Copy>
      <Copy muted>{timezone}</Copy>
      <View style={styles.row}>
        <Button
          secondary
          title={t('previousWeek')}
          disabled={page === 3}
          onPress={() => move(page + 1)}
        />
        <Button
          secondary
          title={t('nextWeek')}
          disabled={page === 0}
          onPress={() => move(page - 1)}
        />
        <Button secondary title={t('currentWeek')} disabled={page === 0} onPress={() => move(0)} />
        <Button secondary title={t('refresh')} onPress={refresh} />
      </View>
      {(profile.loading || summary.loading) && <Busy />}
      {(profile.error && !ready) || summary.error ? (
        <Card>
          <Copy>{t('connection')}</Copy>
          <Button title={t('tryAgain')} onPress={refresh} />
        </Card>
      ) : null}
      {summary.data && (
        <Card>
          <Copy>{t('weekSummary')}</Copy>
          <Text style={{ fontSize: 34, fontWeight: '700', color: palette.accent }}>
            {summary.data.confirmedPercentage === null
              ? '—'
              : `${summary.data.confirmedPercentage}%`}
          </Text>
          <Copy>
            {t('adherence')}: {summary.data.taken + summary.data.late} / {summary.data.evaluated}
          </Copy>
          <Copy muted>{t('historyExplanation')}</Copy>
          {summary.data.confirmedPercentage === null && <Copy muted>{t('noAdherence')}</Copy>}
          {(['taken', 'late', 'missed', 'skipped', 'pending'] as const).map((status) => (
            <Copy key={status}>
              {t(status)}: {summary.data![status]}
            </Copy>
          ))}
        </Card>
      )}
      <Copy>{t('historyDay')}</Copy>
      <Choices
        options={window.days}
        value={date}
        onChange={setSelected}
        label={(value) => displayDate(value, language, true)}
      />
      <Choices
        options={doseFilters}
        value={filter}
        onChange={setFilter}
        label={(value) => t(value)}
      />
      {day.loading && <Busy />}
      {!!day.error && (
        <Card>
          <Copy>{t('connection')}</Copy>
          <Button title={t('tryAgain')} onPress={day.reload} />
        </Card>
      )}
      {day.data && visible.length === 0 && (
        <Card>
          <Copy muted>{t(day.data.length === 0 ? 'noDoses' : 'historyNoMatches')}</Copy>
        </Card>
      )}
      {day.data && day.data.length >= 500 && <Copy muted>{t('historyLimit')}</Copy>}
      {visible.map((dose) => (
        <Card key={dose.id}>
          <Copy>
            {dose.drugName} · {dose.dosage}
          </Copy>
          <Copy>{t(dose.status)}</Copy>
          <Copy muted>
            {t('scheduledAt')}:{' '}
            {new Date(dose.scheduledAt).toLocaleTimeString(language, {
              timeZone: dose.timezone,
              hour: '2-digit',
              minute: '2-digit',
            })}
          </Copy>
          {dose.takenAt && (
            <Copy muted>
              {t('recordedAt')}:{' '}
              {new Date(dose.takenAt).toLocaleString(language, { timeZone: dose.timezone })}
            </Copy>
          )}
          {dose.instructions && <Copy muted>{dose.instructions}</Copy>}
        </Card>
      ))}
    </Page>
  );
}
