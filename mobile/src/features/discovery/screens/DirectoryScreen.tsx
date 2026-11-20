import React, { useState } from 'react';
import { SpecialtyPicker } from '../components/SpecialtyPicker';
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
import { directoryPath } from '../model';
import { currentLocation } from '../location';
import type { DirectoryFilters, DirectoryPage } from '../types';
import { ClinicMap } from '../components/ClinicMap';

export function DirectoryScreen({ navigate }: { navigate: Navigate }) {
  const { t } = useApp(),
    w = useWords(),
    { busy, run } = useAction();
  const [draft, setDraft] = useState<DirectoryFilters>({ name: '', specialty: '', area: '' });
  const [filters, setFilters] = useState(draft),
    [offset, setOffset] = useState(0),
    [view, setView] = useState<'list' | 'map'>('list');
  const [locationNotice, setLocationNotice] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const result = useResource<DirectoryPage>(directoryPath(filters, offset));
  const specialties = useResource<string[]>('/api/doctor-directory/specialties');
  const apply = (value: DirectoryFilters) => {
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
          'Choose a specialty and area, then contact the clinic.',
          'اختار التخصص والمنطقة، وتواصل مع العيادة المناسبة.',
        )}
      </Copy>
      <Button
        secondary
        icon="search"
        expanded={showFilters}
        title={w('Choose specialty and area', 'اختيار التخصص والمنطقة')}
        onPress={() => setShowFilters(!showFilters)}
      />
      <Copy muted>
        {filters.specialty || w('All specialties', 'كل التخصصات')} ·{' '}
        {filters.area || w('All areas', 'كل المناطق')}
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
          <Field
            label={w('Area or address', 'المنطقة أو العنوان')}
            value={draft.area}
            maxLength={120}
            onChangeText={(area) => setDraft({ ...draft, area })}
          />
          <SpecialtyPicker
            options={specialties.data ?? []}
            value={draft.specialty}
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
            setLocationNotice(
              w(
                'Locating… You can also search by area.',
                'جارٍ تحديد الموقع… تقدر تبحث بالمنطقة أيضًا.',
              ),
            );
            const location = await currentLocation().catch(() => null);
            if (!location) {
              setLocationNotice(
                w(
                  'Location unavailable. Enter an area to continue.',
                  'الموقع غير متاح. اكتب المنطقة للمتابعة.',
                ),
              );
              return;
            }
            const next = { ...draft, location };
            setDraft(next);
            apply(next);
            setLocationNotice(
              w(
                'Sorted by distance from your selected location.',
                'الترتيب حسب المسافة من موقعك المختار.',
              ),
            );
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
            setLocationNotice('');
          }}
        />
      )}
      {!!locationNotice && <Notice>{locationNotice}</Notice>}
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
            'Try another area or specialty. Only doctors who publish clinics appear.',
            'جرّب منطقة أو تخصص آخر. يظهر فقط الأطباء الذين اختاروا نشر عياداتهم.',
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
          const clinic = doctor.clinics.find((c) => c.id === activePin) || doctor.clinic;
          return (
            <Card key={doctor.id}>
              <Copy bold>{doctor.name}</Copy>
              <Copy>{doctor.specialty}</Copy>
              <Copy muted>
                {clinic.name} · {clinic.area}
              </Copy>
              <Copy muted>{clinic.address}</Copy>
              {doctor.distanceKm !== null && view === 'list' && (
                <Copy muted>
                  {doctor.distanceKm < 1
                    ? w('Less than 1 km', 'أقل من كيلومتر')
                    : doctor.distanceKm.toFixed(1) + ' ' + w('km away', 'كم تقريبًا')}
                </Copy>
              )}
              <Copy muted>
                {doctor.clinicCount} {w('matching clinic(s)', 'عيادة مطابقة')}
              </Copy>
              <Button
                secondary
                title={w('Doctor and clinic details', 'الطبيب وتفاصيل العيادة')}
                onPress={() =>
                  navigate('doctor-public', { doctorId: doctor.id, clinicId: clinic.id })
                }
              />
            </Card>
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
      <Copy muted>
        {w(
          'Directory listing does not grant access to your medical record. No appointment is booked here.',
          'ظهور الطبيب هنا لا يمنحه صلاحية لسجلك الطبي. لا يتم حجز موعد من هذه الصفحة.',
        )}
      </Copy>
    </Page>
  );
}
