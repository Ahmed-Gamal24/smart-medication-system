import React, { useState } from 'react';
import { Alert, View } from 'react-native';
import * as Crypto from 'expo-crypto';
import { useApp } from '../AppContext';
import {
  Button,
  Busy,
  Card,
  Choices,
  Copy,
  Field,
  Page,
  styles,
  useAction,
} from '../components/ui';
import { TreatmentCard } from '../components/TreatmentCard';
import type { Navigate } from '../core/navigation';
import { usePage } from '../components/usePage';
import { Paging } from '../components/Paging';
import { localDate } from '../core/dates';
import { treatmentBody, type DraftMedication } from '../core/treatment';
import type { ClinicalRelation, Treatment } from '../core/types';
const freshDrug = (): DraftMedication => ({
  key: Crypto.randomUUID(),
  drugName: '',
  dosage: '',
  instructions: '',
  totalDays: '',
  schedules: [{ time: '09:00', frequency: 'daily', days: [] }],
});
export function TreatmentScreen({ navigate }: { navigate: Navigate }) {
  const { api, session, t, language } = useApp(),
    { busy, run } = useAction();
  const [editing, setEditing] = useState(false),
    [patient, setPatient] = useState(''),
    [diagnosis, setDiagnosis] = useState(''),
    [start, setStart] = useState(localDate(new Date(), 'Africa/Cairo')),
    [end, setEnd] = useState(''),
    [drugs, setDrugs] = useState<DraftMedication[]>(() => [freshDrug()]);
  const [command, setCommand] = useState<{ eventId: string; payload: string } | null>(null);
  const [status, setStatus] = useState<'all' | 'active' | 'completed' | 'cancelled'>('all');
  const treatments = usePage<Treatment>(
    '/api/treatments' + (status === 'all' ? '' : '?status=' + status),
  );
  const relations = usePage<ClinicalRelation>(
    session?.role === 'doctor' ? '/api/doctor-patient-relations' : null,
  );
  const update = (index: number, change: Partial<DraftMedication>) =>
    setDrugs((items) => items.map((item, n) => (n === index ? { ...item, ...change } : item)));
  const create = () =>
    run(async () => {
      const body = treatmentBody(patient, diagnosis, start, end, drugs),
        payload = JSON.stringify(body);
      const eventId = command?.payload === payload ? command.eventId : Crypto.randomUUID();
      setCommand({ eventId, payload });
      await api.request('/api/treatments', 'POST', { eventId, ...body });
      setCommand(null);
      setEditing(false);
      setDrugs([freshDrug()]);
      setDiagnosis('');
      treatments.reload();
      Alert.alert(t('done'));
    });
  const weekdays =
    language === 'ar'
      ? ['الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت', 'الأحد']
      : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  return (
    <Page>
      <Copy heading>{t('treatment')}</Copy>
      <Choices
        options={['all', 'active', 'completed', 'cancelled'] as const}
        value={status}
        onChange={setStatus}
        label={(value) => t(value)}
      />
      <View style={styles.row}>
        <Button secondary title={t('refresh')} onPress={treatments.reload} />
        {session?.role === 'doctor' && (
          <Button
            title={editing ? t('cancel') : t('newTreatment')}
            onPress={() => setEditing(!editing)}
          />
        )}
      </View>
      {editing && (
        <Card>
          <Copy>{t('selectPatient')}</Copy>
          {patient && (
            <Copy muted>
              {t('patientId')}: {patient}
            </Copy>
          )}
          {relations.loading && <Busy />}
          {!!relations.error && (
            <Button secondary title={t('tryAgain')} onPress={relations.reload} />
          )}
          {relations.data
            ?.filter((r) => r.status === 'accepted')
            .map((r) => (
              <Button
                key={r.id}
                secondary={patient !== r.patientId}
                title={r.patientName}
                onPress={() => setPatient(r.patientId)}
              />
            ))}
          <Paging page={relations} />
          <Field
            label={t('diagnosis')}
            value={diagnosis}
            onChangeText={setDiagnosis}
            maxLength={255}
          />
          <Field label={t('startDate')} value={start} onChangeText={setStart} maxLength={10} />
          <Field label={t('endDate')} value={end} onChangeText={setEnd} maxLength={10} />
          {drugs.map((drug, index) => (
            <Card key={drug.key}>
              <Copy>
                {t('treatment')} · {index + 1}
              </Copy>
              <Field
                label={t('drugName')}
                value={drug.drugName}
                onChangeText={(drugName) => update(index, { drugName })}
                maxLength={255}
              />
              <Field
                label={t('dosage')}
                value={drug.dosage}
                onChangeText={(dosage) => update(index, { dosage })}
                maxLength={255}
              />
              <Field
                label={t('instructions')}
                value={drug.instructions}
                onChangeText={(instructions) => update(index, { instructions })}
                multiline
                maxLength={4000}
              />
              <Field
                label={t('totalDays')}
                value={drug.totalDays}
                onChangeText={(totalDays) => update(index, { totalDays })}
                keyboardType="number-pad"
                maxLength={4}
              />
              {drug.schedules.map((slot, n) => {
                const patch = (value: Partial<typeof slot>) =>
                  update(index, {
                    schedules: drug.schedules.map((s, i) => (i === n ? { ...s, ...value } : s)),
                  });
                return (
                  <View key={n} style={{ gap: 10 }}>
                    <Field
                      label={t('scheduleTime')}
                      value={slot.time}
                      onChangeText={(time) => patch({ time })}
                      maxLength={5}
                    />
                    <View style={styles.row}>
                      {(['daily', 'specific_days', 'as_needed'] as const).map((f) => (
                        <Button
                          key={f}
                          secondary={slot.frequency !== f}
                          title={t(f)}
                          onPress={() => patch({ frequency: f, days: [] })}
                        />
                      ))}
                    </View>
                    {slot.frequency === 'specific_days' && (
                      <View style={styles.row}>
                        {weekdays.map((day, i) => (
                          <Button
                            key={i}
                            title={day}
                            secondary={!slot.days.includes(i + 1)}
                            onPress={() =>
                              patch({
                                days: slot.days.includes(i + 1)
                                  ? slot.days.filter((d) => d !== i + 1)
                                  : [...slot.days, i + 1],
                              })
                            }
                          />
                        ))}
                      </View>
                    )}
                    {slot.frequency === 'as_needed' && <Copy muted>{t('asNeededBody')}</Copy>}
                    {drug.schedules.length > 1 && (
                      <Button
                        secondary
                        title={t('removeSchedule')}
                        onPress={() =>
                          update(index, { schedules: drug.schedules.filter((_, i) => i !== n) })
                        }
                      />
                    )}
                  </View>
                );
              })}
              {drug.schedules.length < 6 && (
                <Button
                  secondary
                  title={t('addSchedule')}
                  onPress={() =>
                    update(index, {
                      schedules: [
                        ...drug.schedules,
                        { time: '18:00', frequency: 'daily', days: [] },
                      ],
                    })
                  }
                />
              )}
              {drugs.length > 1 && (
                <Button
                  secondary
                  title={t('removeMedication')}
                  onPress={() => setDrugs((items) => items.filter((_, i) => i !== index))}
                />
              )}
            </Card>
          ))}
          {drugs.length < 10 && (
            <Button
              secondary
              title={t('addMedication')}
              onPress={() => setDrugs((items) => [...items, freshDrug()])}
            />
          )}
          <Button title={t('save')} onPress={create} disabled={busy || !patient} />
        </Card>
      )}
      {treatments.loading && <Busy />}
      {!!treatments.error && (
        <Card>
          <Copy>{t('connection')}</Copy>
          <Button title={t('tryAgain')} onPress={treatments.reload} />
        </Card>
      )}
      {treatments.data?.length === 0 && (
        <Card>
          <Copy muted>{t('noTreatment')}</Copy>
          {treatments.offset === 0 && (
            <>
              <Copy muted>
                {t(
                  session?.role === 'doctor'
                    ? 'noTreatmentDoctor'
                    : session?.role === 'caregiver'
                      ? 'noTreatmentCaregiver'
                      : 'treatmentBody',
                )}
              </Copy>
              <Button secondary title={t('openTeam')} onPress={() => navigate('team')} />
            </>
          )}
        </Card>
      )}
      {treatments.data?.map((rx) => (
        <TreatmentCard key={rx.id} treatment={rx} />
      ))}
      <Paging page={treatments} />
    </Page>
  );
}
