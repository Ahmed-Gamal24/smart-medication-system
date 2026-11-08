import React, { useState } from 'react';
import { View } from 'react-native';
import { useApp } from '../AppContext';
import { displayDate } from '../core/dates';
import type { Treatment } from '../core/types';
import { Button, Card, Copy, styles } from './ui';

export function TreatmentCard({ treatment: rx }: { treatment: Treatment }) {
  const { t, language } = useApp();
  const [expanded, setExpanded] = useState(false);
  const weekdays =
    language === 'ar'
      ? ['الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت', 'الأحد']
      : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const status =
    rx.status === 'active' || rx.status === 'completed' || rx.status === 'cancelled'
      ? t(rx.status)
      : rx.status;
  return (
    <Card>
      <Copy>{rx.diagnosis || t('treatment')}</Copy>
      <Copy muted>
        {rx.patientName} · {rx.doctorName}
      </Copy>
      <Copy>{status}</Copy>
      <Copy muted>
        {t('start')}: {displayDate(rx.startDate, language)}
      </Copy>
      <Copy muted>
        {t('end')}: {rx.endDate ? displayDate(rx.endDate, language) : t('noEndDate')}
      </Copy>
      <Copy>
        {t('medicationCount')}: {rx.medications.length}
      </Copy>
      {!expanded &&
        rx.medications.map((drug) => (
          <Copy muted key={drug.id}>
            {drug.drugName} · {drug.dosage}
            {!drug.active ? ' · ' + t('inactive') : ''}
          </Copy>
        ))}
      <Button
        secondary
        title={t(expanded ? 'hideDetails' : 'showDetails')}
        expanded={expanded}
        onPress={() => setExpanded((value) => !value)}
      />
      {expanded && (
        <>
          {rx.notes && (
            <>
              <Copy>{t('treatmentNotes')}</Copy>
              <Copy muted>{rx.notes}</Copy>
            </>
          )}
          {rx.medications.map((drug) => (
            <View key={drug.id} style={{ gap: 8 }}>
              <View style={styles.divider} />
              <Copy>
                {drug.drugName} · {drug.dosage}
              </Copy>
              {!drug.active && <Copy muted>{t('inactive')}</Copy>}
              {drug.instructions && (
                <>
                  <Copy>{t('instructions')}</Copy>
                  <Copy muted>{drug.instructions}</Copy>
                </>
              )}
              {drug.schedules.map((slot) => (
                <View key={slot.id} style={{ gap: 4 }}>
                  <Copy muted>
                    {t(slot.frequency)}
                    {slot.frequency !== 'as_needed' ? ' · ' + slot.time.slice(0, 5) : ''}
                  </Copy>
                  {slot.frequency === 'as_needed' && <Copy muted>{t('asNeededBody')}</Copy>}
                  {slot.days.length > 0 && (
                    <Copy muted>
                      {slot.days
                        .map((day) => weekdays[day - 1])
                        .join(language === 'ar' ? '، ' : ', ')}
                    </Copy>
                  )}
                </View>
              ))}
            </View>
          ))}
        </>
      )}
    </Card>
  );
}
