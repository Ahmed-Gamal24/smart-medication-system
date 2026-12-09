import React from 'react';
import { View } from 'react-native';
import { useApp } from '../../../AppContext';
import { Button, Card, Copy, palette, useWords } from '../../../components/ui';
import { DetailRow } from '../../../components/RecordDetails';
import { Icon } from '../../../design/icons';
import { governorateLabel, specialtyLabel } from '../../../reference/catalog';
import type { Clinic, DoctorListing } from '../types';
export function DoctorResultCard({
  doctor,
  clinic,
  showDistance,
  onOpen,
}: {
  doctor: DoctorListing;
  clinic: Clinic;
  showDistance: boolean;
  onOpen: () => void;
}) {
  const { language } = useApp(),
    w = useWords();
  return (
    <Card>
      <View
        style={{
          flexDirection: language === 'ar' ? 'row-reverse' : 'row',
          alignItems: 'center',
          gap: 12,
        }}
      >
        <View style={{ padding: 14, borderRadius: 18, backgroundColor: palette.soft }}>
          <Icon name="person" size={28} />
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          <Copy muted>{w('Doctor / clinic', 'الطبيب / العيادة')}</Copy>
          <Copy bold style={{ fontSize: 22 }}>
            {doctor.name}
          </Copy>
        </View>
      </View>
      <View
        style={{
          backgroundColor: palette.soft,
          borderRadius: 12,
          paddingHorizontal: 12,
          paddingVertical: 5,
        }}
      >
        <DetailRow
          label={w('Specialty', 'التخصص')}
          value={specialtyLabel(doctor.specialty, language) || w('Not provided', 'غير متاح')}
        />
      </View>
      <View style={{ gap: 2 }}>
        <DetailRow label={w('Clinic', 'العيادة')} value={clinic.name} />
        {!!clinic.governorate && (
          <DetailRow
            label={w('Governorate', 'المحافظة')}
            value={governorateLabel(clinic.governorate, language)}
          />
        )}
        {!!clinic.area && <DetailRow label={w('District', 'الحي / المدينة')} value={clinic.area} />}
        {!!clinic.address && <DetailRow label={w('Address', 'العنوان')} value={clinic.address} />}
        {showDistance && doctor.distanceKm !== null && (
          <DetailRow
            label={w('Approx. distance', 'المسافة التقريبية')}
            value={
              doctor.distanceKm < 1
                ? w('Less than 1 km', 'أقل من كيلومتر')
                : doctor.distanceKm.toFixed(1) + ' ' + w('km', 'كم')
            }
          />
        )}
      </View>
      {doctor.clinicCount > 1 && (
        <Copy muted>
          {w(
            `${doctor.clinicCount} matching branches · open to see hours and contact details`,
            `${doctor.clinicCount} فروع مطابقة · افتح لعرض المواعيد والتواصل`,
          )}
        </Copy>
      )}
      <Button
        secondary
        title={w('Doctor and clinic details', 'الطبيب وتفاصيل العيادة')}
        onPress={onOpen}
      />
    </Card>
  );
}
