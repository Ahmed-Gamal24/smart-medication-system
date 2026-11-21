import React, { useState } from 'react';
import { View } from 'react-native';
import { useApp } from '../AppContext';
import { displayDate } from '../core/dates';
import type { Treatment } from '../core/types';
import { Button, Card, Copy, StatusBadge, palette, useWords } from './ui';
import { DetailRow, MedicineSummary } from './RecordDetails';
import { specialtyLabel } from '../reference/catalog';
export function TreatmentCard({ treatment: rx }: { treatment: Treatment }) {
  const { t, language } = useApp(),
    w = useWords();
  const [expanded, setExpanded] = useState(false);
  return (
    <Card>
      <StatusBadge status={rx.status} />
      <DetailRow label={w('Patient', 'المريض')} value={rx.patientName} />
      <DetailRow
        label={rx.source === 'personal' ? w('Source', 'المصدر') : w('Doctor', 'الطبيب')}
        value={rx.source === 'personal' ? w('Personal reminder', 'تذكير شخصي') : rx.doctorName}
      />
      {rx.doctorSpecialty && (
        <DetailRow
          label={w('Specialty', 'التخصص')}
          value={specialtyLabel(rx.doctorSpecialty, language)}
        />
      )}
      <DetailRow label={t('diagnosis')} value={rx.diagnosis || t('notProvided')} />
      <DetailRow label={t('start')} value={displayDate(rx.startDate, language)} />
      <DetailRow
        label={t('end')}
        value={rx.endDate ? displayDate(rx.endDate, language) : t('noEndDate')}
      />
      <Copy bold>
        {t('medicationCount')}: {rx.medications.length}
      </Copy>
      {rx.medications.map((drug) => (
        <View
          key={drug.id}
          style={{ padding: 14, borderRadius: 14, backgroundColor: palette.paper }}
        >
          <MedicineSummary drug={drug} showInstructions={expanded} />
          {!drug.active && <StatusBadge status="inactive" />}
        </View>
      ))}
      <Button
        secondary
        title={t(expanded ? 'hideDetails' : 'showDetails')}
        expanded={expanded}
        onPress={() => setExpanded(!expanded)}
      />
      {expanded && rx.notes && <DetailRow label={t('treatmentNotes')} value={rx.notes} />}
    </Card>
  );
}
