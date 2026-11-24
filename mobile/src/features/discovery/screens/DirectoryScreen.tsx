import { DoctorResultCard } from '../components/DoctorResultCard';
import React, { useState } from 'react';
import { Linking } from 'react-native';
import { SelectionField } from '../../../components/SelectionField';
import {
  GOVERNORATES,
  SPECIALTIES,
  governorateLabel,
  specialtyLabel,
} from '../../../reference/catalog';
import { useApp } from '../../../AppContext';
import {
  Button,
  Busy,
  Card,
  Choices,
  Copy,
  Empty,
  Field,
  Notice,
  Page,
  useAction,
  useWords,
} from '../../../components/ui';
import { useResource } from '../../../components/useResource';
import type { Navigate } from '../../../core/navigation';
import { directoryPath, displayClinic } from '../model';
import { useDeviceLocation } from '../useDeviceLocation';
import type { DirectoryFilters, DirectoryPage } from '../types';
import { ClinicMap } from '../components/ClinicMap';

export function DirectoryScreen({ navigate }: { navigate: Navigate }) {
  const { t, language } = useApp(),
    w = useWords(),
    { busy, run } = useAction();
  const [draft, setDraft] = useState<DirectoryFilters>({
    name: '',
    specialty: '',
    area: '',
    governorate: '',
  });
  const [filters, setFilters] = useState(draft),
    [offset, setOffset] = useState(0),
    [view, setView] = useState<'list' | 'map'>('list');
  const geo = useDeviceLocation('search');
  const [showFilters, setShowFilters] = useState(false);
  const result = useResource<DirectoryPage>(directoryPath(filters, offset));
  const apply = (value: DirectoryFilters) => {
    geo.cancel();
    setSelected(undefined);
    setFilters(value);
    setOffset(0);
    setShowFilters(false);
  };
  const pins = (result.data?.items ?? []).flatMap((doctor) =>
    doctor.clinics.map((clinic) => ({
      id: clinic.id,
      latitude: clinic.latitude,
      longitude: clinic.longitude,
      label: doctor.name + ' · ' + clinic.name,
      doctorId: doctor.id,
    })),
  );
  const [selected, setSelected] = useState<string>();
  const activePin = selected ?? pins[0]?.id;
  const selectedPin = pins.find((pin) => pin.id === activePin),
    selectedDoctor = result.data?.items.find((doctor) => doctor.id === selectedPin?.doctorId);
  return (
    <Page>
      <Copy heading>{w('Find a doctor', 'ابحث عن طبيب')}</Copy>
      <Copy muted>
        {w(
          'Choose a specialty and find clinics near you.',
          'اختار التخصص واعرف العيادات القريبة منك.',
        )}
      </Copy>
      <Button
        secondary
        icon="search"
        expanded={showFilters}
        title={w('Choose specialty and governorate', 'اختيار التخصص والمحافظة')}
        onPress={() => setShowFilters(!showFilters)}
      />
      <Copy muted>
        {specialtyLabel(filters.specialty, language) || w('All specialties', 'كل التخصصات')} ·{' '}
        {governorateLabel(filters.governorate, language) || w('All governorates', 'كل المحافظات')}
        {filters.name ? ' · ' + filters.name : ''}
      </Copy>
      {showFilters && (
        <Card>
          <Field
            label={w('Doctor name (optional)', 'اسم الطبيب (اختياري)')}
            value={draft.name}
            maxLength={255}
            onChangeText={(name) => setDraft({ ...draft, name })}
          />
          <SelectionField
            label={w('Governorate', 'المحافظة')}
            options={GOVERNORATES}
            value={draft.governorate || ''}
            emptyLabel={w('All governorates', 'كل المحافظات')}
            onChange={(governorate) => setDraft({ ...draft, governorate })}
          />
          <SelectionField
            label={w('Specialty', 'التخصص')}
            options={SPECIALTIES}
            value={draft.specialty}
            emptyLabel={w('All specialties', 'كل التخصصات')}
            onChange={(specialty) => setDraft({ ...draft, specialty })}
          />
          <Button
            title={w('Show doctors', 'عرض الأطباء')}
            icon="search"
            onPress={() => {
              setSelected(undefined);
              apply(draft);
            }}
          />
        </Card>
      )}
      <Button
        secondary
        title={w('Find nearest clinics', 'الأقرب لموقعي')}
        icon="pin"
        disabled={busy}
        onPress={() =>
          run(async () => {
            const location = await geo.locate();
            if (!location) return;
            const next = { ...draft, location };
            setDraft(next);
            apply(next);
          })
        }
      />
      {filters.location && (
        <Button
          quiet
          title={w('Stop using my location', 'إلغاء استخدام موقعي')}
          onPress={() => {
            const next = { ...draft, location: undefined };
            setDraft(next);
            apply(next);
            geo.clear();
          }}
        />
      )}
      {!!geo.message && <Notice>{geo.message}</Notice>}
      {geo.needsSettings && (
        <Button
          secondary
          title={w('Open location settings', 'فتح إعدادات الموقع')}
          onPress={geo.openSettings}
        />
      )}
      <Choices
        options={['list', 'map'] as const}
        value={view}
        onChange={setView}
        label={(v) => (v === 'list' ? w('List', 'قائمة') : w('Map', 'خريطة'))}
      />
      {result.loading && <Busy />}
      {!!result.error && (
        <Empty title={t('connection')} action={t('tryAgain')} onPress={result.reload} />
      )}
      {result.data?.items.length === 0 && (
        <Empty
          title={w('No matching doctors yet', 'لا يوجد أطباء مطابقون حاليًا')}
          body={w(
            'Try another area or specialty. Coverage is still growing.',
            'جرّب منطقة أو تخصص تاني. بنوسّع تغطية الدليل باستمرار.',
          )}
        />
      )}
      {view === 'map' && !!pins.length && (
        <>
          <ClinicMap
            key={directoryPath(filters, offset)}
            pins={pins}
            selected={activePin}
            onSelect={setSelected}
          />
          <Copy muted>
            {w(
              'Pins show matching clinics on this results page. Tap a pin to choose its branch.',
              'العلامات لعيادات النتائج في الصفحة الحالية. اضغط على العلامة لاختيار الفرع.',
            )}
          </Copy>
        </>
      )}
      {(view === 'map' ? (selectedDoctor ? [selectedDoctor] : []) : (result.data?.items ?? [])).map(
        (doctor) => {
          const clinic = displayClinic(doctor, view, activePin);
          return (
            <DoctorResultCard
              key={doctor.id}
              doctor={doctor}
              clinic={clinic}
              showDistance={view === 'list'}
              onOpen={() => navigate('doctor-public', { doctorId: doctor.id, clinicId: clinic.id })}
            />
          );
        },
      )}
      {(offset > 0 || result.data?.hasMore) && (
        <Card>
          {offset > 0 && (
            <Button
              secondary
              title={w('Previous results', 'النتائج السابقة')}
              onPress={() => {
                setSelected(undefined);
                setOffset(Math.max(0, offset - 20));
              }}
            />
          )}
          {result.data?.hasMore && (
            <Button
              secondary
              title={w('More doctors', 'أطباء آخرون')}
              onPress={() => {
                setSelected(undefined);
                setOffset(offset + 20);
              }}
            />
          )}
        </Card>
      )}
      <Button
        quiet
        title={w(
          'Directory data: © OpenStreetMap contributors · ODbL',
          'بيانات الدليل: © مساهمو OpenStreetMap · ODbL',
        )}
        onPress={() => Linking.openURL('https://www.openstreetmap.org/copyright')}
      />
      <Copy muted>
        {w(
          'Directory listing does not grant access to your medical record. No appointment is booked here.',
          'ظهور الطبيب هنا لا يمنحه صلاحية لسجلك الطبي. لا يتم حجز موعد من هذه الصفحة.',
        )}
      </Copy>
    </Page>
  );
}
