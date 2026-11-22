import React, { useEffect, useRef, useState } from 'react';
import { Switch, View } from 'react-native';
import * as Crypto from 'expo-crypto';
import { useApp } from '../../../AppContext';
import {
  Button,
  Busy,
  Card,
  Copy,
  Empty,
  Field,
  Notice,
  Page,
  Row,
  useAction,
  useWords,
} from '../../../components/ui';
import { SelectionField } from '../../../components/SelectionField';
import { EGYPT_TIMEZONE, GOVERNORATES } from '../../../reference/catalog';
import { CalendarField } from '../../../components/CalendarField';
import { useResource } from '../../../components/useResource';
import { ApiError, UserFacingError } from '../../../core/client';
import { normalizeDigits } from '../../../core/treatment';
import type { RouteParams } from '../../../core/navigation';
import { useDeviceLocation } from '../useDeviceLocation';
import { validClinic } from '../model';
import { clinicPayload, clinicFailure } from '../clinicForm';
import type { ClinicWrite, Practice } from '../types';
import { ClinicMap } from '../components/ClinicMap';
export function ClinicEditorScreen({ clinicId, onDone }: RouteParams & { onDone: () => void }) {
  const { api, t, language } = useApp(),
    w = useWords(),
    { busy, run } = useAction();
  const practice = useResource<Practice>('/api/my-practice');
  const id = useRef(clinicId ?? Crypto.randomUUID()).current;
  const [value, setValue] = useState<ClinicWrite>({
    name: '',
    area: '',
    governorate: '',
    address: '',
    phone: '',
    latitude: NaN,
    longitude: NaN,
    timezone: EGYPT_TIMEZONE,
    published: false,
    revision: 0,
    hours: [],
  });
  const [conflict, setConflict] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [loaded, setLoaded] = useState(!clinicId),
    [showMap, setShowMap] = useState(false),
    [manual, setManual] = useState(false);
  const geo = useDeviceLocation('clinic');
  const [latitude, setLatitude] = useState(''),
    [longitude, setLongitude] = useState('');
  useEffect(() => {
    if (loaded || !practice.data) return;
    const clinic = practice.data.clinics.find((c) => c.id === id);
    if (clinic) {
      const { id: _id, ...draft } = clinic;
      setValue({ ...draft, governorate: draft.governorate ?? '', timezone: EGYPT_TIMEZONE });
      setLatitude(String(clinic.latitude));
      setLongitude(String(clinic.longitude));
      setLoaded(true);
    } else if (!practice.loading && !clinicId) {
      setLoaded(true);
    }
  }, [practice.data, practice.loading, clinicId, id, loaded]);
  const field = <K extends keyof ClinicWrite>(key: K, next: ClinicWrite[K]) =>
    setValue((previous) => ({ ...previous, [key]: next }));
  const coordinates = (point: { latitude: number; longitude: number }) => {
    setLatitude(point.latitude.toFixed(6));
    setLongitude(point.longitude.toFixed(6));
    setValue((previous) => ({ ...previous, latitude: point.latitude, longitude: point.longitude }));
  };
  const save = () =>
    run(async () => {
      setSaveError('');
      const payload = clinicPayload(value);
      if (!validClinic(payload))
        throw new UserFacingError(
          w(
            'Complete clinic details, select its location and at least one visiting day with different opening and closing times.',
            'أكمل بيانات العيادة وحدد موقعها ويوم عمل واحد على الأقل، بوقت فتح وإغلاق مختلفين.',
          ),
        );
      try {
        await api.request('/api/my-practice/clinics/' + id, 'PUT', payload);
        onDone();
      } catch (error) {
        if (error instanceof ApiError && error.status === 409) setConflict(true);
        setSaveError(clinicFailure(error, language === 'ar'));
      }
    });
  if (!loaded)
    return (
      <Page>
        {practice.loading ? (
          <Busy />
        ) : (
          <Empty
            title={practice.data ? w('Clinic not found', 'العيادة غير موجودة') : t('connection')}
            action={t('tryAgain')}
            onPress={practice.reload}
          />
        )}
      </Page>
    );
  return (
    <Page>
      <Copy heading>
        {clinicId ? w('Edit clinic', 'تعديل العيادة') : w('Add a clinic', 'إضافة عيادة')}
      </Copy>
      {!!saveError && <Notice tone="warning">{saveError}</Notice>}
      {conflict && (
        <Notice tone="warning">
          <Copy>
            {w(
              'The clinic changed or your earlier save already completed. Reload the saved version before editing again.',
              'العيادة اتعدلت أو طلب الحفظ السابق تم بالفعل. أعد تحميل النسخة المحفوظة قبل التعديل.',
            )}
          </Copy>
          <Button
            secondary
            title={w('Discard edits and reload', 'تجاهل التعديلات وإعادة التحميل')}
            onPress={() => {
              setLoaded(false);
              setConflict(false);
              practice.reload();
            }}
          />
        </Notice>
      )}
      <Card>
        <Field
          label={w('Clinic name', 'اسم العيادة')}
          value={value.name}
          maxLength={120}
          editable={!busy}
          onChangeText={(next) => field('name', next)}
        />
        <SelectionField
          label={w('Governorate', 'المحافظة')}
          options={GOVERNORATES}
          value={value.governorate}
          onChange={(next) => field('governorate', next)}
          disabled={busy}
        />
        <Field
          label={w('District / city', 'الحي / المدينة')}
          value={value.area}
          maxLength={120}
          editable={!busy}
          onChangeText={(next) => field('area', next)}
        />
        <Field
          label={w('Full address', 'العنوان بالتفصيل')}
          value={value.address}
          maxLength={500}
          multiline
          editable={!busy}
          onChangeText={(next) => field('address', next)}
        />
        <Field
          label={w('Clinic phone', 'هاتف العيادة')}
          value={value.phone}
          maxLength={40}
          keyboardType="phone-pad"
          editable={!busy}
          onChangeText={(next) => field('phone', normalizeDigits(next))}
        />
      </Card>
      <Card>
        <Copy bold>{w('Clinic location', 'موقع العيادة')}</Copy>
        <Copy muted>
          {Number.isFinite(value.latitude) && Number.isFinite(value.longitude)
            ? w(
                'Location selected. Check that it is the clinic’s location.',
                'تم تحديد الموقع. تأكد أنه مكان العيادة.',
              )
            : w(
                'Select the clinic on the map or use your location while at the clinic.',
                'حدد العيادة على الخريطة أو استخدم موقعك وأنت داخل العيادة.',
              )}
        </Copy>
        <Button
          secondary
          icon="pin"
          title={w('Use my current location', 'استخدام موقعي الحالي')}
          disabled={busy}
          onPress={() =>
            run(async () => {
              const point = await geo.locate();
              if (point) {
                coordinates(point);
                setShowMap(true);
              }
            })
          }
        />
        {!!geo.message && <Copy muted>{geo.message}</Copy>}
        {geo.needsSettings && (
          <Button
            secondary
            title={w('Open location settings', 'فتح إعدادات الموقع')}
            onPress={geo.openSettings}
          />
        )}
        <Button
          secondary
          icon="map"
          title={
            showMap ? w('Close map', 'إغلاق الخريطة') : w('Choose on map', 'تحديد على الخريطة')
          }
          disabled={busy}
          onPress={() => setShowMap(!showMap)}
        />
        {showMap && (
          <>
            <Copy muted>
              {w(
                'Move and zoom, then tap the clinic location.',
                'حرك وكبّر الخريطة ثم اضغط على مكان العيادة.',
              )}
            </Copy>
            <ClinicMap
              pins={
                Number.isFinite(value.latitude) && Number.isFinite(value.longitude)
                  ? [
                      {
                        id: 'location',
                        label: value.name || w('Clinic', 'العيادة'),
                        latitude: value.latitude,
                        longitude: value.longitude,
                      },
                    ]
                  : []
              }
              onPick={coordinates}
            />
          </>
        )}
        <Button
          quiet
          expanded={manual}
          title={w('Enter coordinates manually', 'إدخال الإحداثيات يدويًا')}
          disabled={busy}
          onPress={() => setManual(!manual)}
        />
        {manual && (
          <>
            <Field
              label={w('Latitude', 'خط العرض')}
              value={latitude}
              keyboardType="numbers-and-punctuation"
              editable={!busy}
              onChangeText={(next) => {
                setLatitude(next);
                field('latitude', next.trim() ? Number(normalizeDigits(next)) : NaN);
              }}
            />
            <Field
              label={w('Longitude', 'خط الطول')}
              value={longitude}
              keyboardType="numbers-and-punctuation"
              editable={!busy}
              onChangeText={(next) => {
                setLongitude(next);
                field('longitude', next.trim() ? Number(normalizeDigits(next)) : NaN);
              }}
            />
          </>
        )}
      </Card>
      <Card>
        <Copy bold>{w('Visiting days and hours', 'أيام ومواعيد العيادة')}</Copy>
        <Copy muted>
          {w(
            'Choose each working day. Overnight hours finish the following day.',
            'اختار أيام العمل. المواعيد الممتدة لليل تنتهي في اليوم التالي.',
          )}
        </Copy>
        {[1, 2, 3, 4, 5, 6, 7].map((day) => {
          const hours = value.hours.find((hour) => hour.day === day),
            label = new Intl.DateTimeFormat(language, { weekday: 'long', timeZone: 'UTC' }).format(
              new Date(Date.UTC(2024, 0, day)),
            );
          return (
            <View key={day} style={{ gap: 12, paddingVertical: 8 }}>
              <Row>
                <Switch
                  accessibilityLabel={label}
                  value={!!hours}
                  disabled={busy}
                  onValueChange={(enabled) =>
                    field(
                      'hours',
                      enabled
                        ? [...value.hours, { day, from: '17:00', to: '21:00' }]
                        : value.hours.filter((hour) => hour.day !== day),
                    )
                  }
                />
                <Copy bold>{label}</Copy>
              </Row>
              {hours && (
                <>
                  <CalendarField
                    mode="time"
                    label={w('Opens at', 'من الساعة')}
                    value={hours.from}
                    disabled={busy}
                    onChange={(from) =>
                      field(
                        'hours',
                        value.hours.map((hour) => (hour.day === day ? { ...hour, from } : hour)),
                      )
                    }
                  />
                  <CalendarField
                    mode="time"
                    label={w('Closes at', 'إلى الساعة')}
                    value={hours.to}
                    disabled={busy}
                    onChange={(to) =>
                      field(
                        'hours',
                        value.hours.map((hour) => (hour.day === day ? { ...hour, to } : hour)),
                      )
                    }
                  />
                </>
              )}
            </View>
          );
        })}
        <Copy muted>
          {w(
            'Clinic times use Cairo time (Egypt), including daylight saving.',
            'المواعيد بتوقيت القاهرة — مصر، مع مراعاة التوقيت الصيفي تلقائيًا.',
          )}
        </Copy>
      </Card>
      <Card>
        <Row>
          <Switch
            accessibilityLabel={w('Publish this clinic', 'نشر هذه العيادة')}
            value={value.published}
            disabled={busy}
            onValueChange={(next) => field('published', next)}
          />
          <Copy bold>{w('Publish this clinic', 'نشر هذه العيادة')}</Copy>
        </Row>
        <Copy muted>
          {w(
            'It appears only when your public profile is also visible.',
            'تظهر للمرضى فقط إذا كان ملفك العام ظاهرًا أيضًا.',
          )}
        </Copy>
      </Card>
      <Notice>
        {w(
          'Your clinic phone and address will be public when published. Never enter a patient’s details here.',
          'هاتف العيادة وعنوانها يظهران للمرضى عند النشر. لا تدخل بيانات مريض هنا.',
        )}
      </Notice>
      <Button
        title={busy ? t('loading') : w('Save clinic', 'حفظ العيادة')}
        disabled={busy}
        onPress={save}
      />
    </Page>
  );
}
