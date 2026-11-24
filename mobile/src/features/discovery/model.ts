import { EGYPT_TIMEZONE, GOVERNORATES } from '../../reference/catalog.ts';
import type { DoctorListing, ClinicWrite, Coordinates, DirectoryFilters } from './types';

export function directoryPath(filters: DirectoryFilters, offset = 0): string {
  const query = new URLSearchParams({
    catalogVersion: '2',
    name: filters.name.trim(),
    specialty: filters.specialty.trim(),
    area: filters.area.trim(),
    governorate: filters.governorate || '',
    limit: '20',
    offset: String(offset),
  });
  if (filters.location) {
    query.set('latitude', String(filters.location.latitude));
    query.set('longitude', String(filters.location.longitude));
  }
  return '/api/doctor-directory?' + query;
}
export function validCoordinates(value: Coordinates): boolean {
  return (
    Number.isFinite(value.latitude) &&
    Number.isFinite(value.longitude) &&
    Math.abs(value.latitude) <= 90 &&
    Math.abs(value.longitude) <= 180
  );
}
/** Pure validation shared by the editor and tests. Server remains authoritative. */
export function validClinic(value: ClinicWrite): boolean {
  if (
    !GOVERNORATES.some((option) => option.code === value.governorate) ||
    value.timezone !== EGYPT_TIMEZONE ||
    !value.name.trim() ||
    value.name.length > 120 ||
    !value.area.trim() ||
    value.area.length > 120 ||
    !value.address.trim() ||
    value.address.length > 500 ||
    !/^[+0-9() .-]{5,40}$/.test(value.phone.trim()) ||
    !validCoordinates(value)
  )
    return false;
  try {
    new Intl.DateTimeFormat('en', { timeZone: value.timezone });
  } catch {
    return false;
  }
  const days = new Set<number>();
  return (
    value.hours.length > 0 &&
    value.hours.length <= 7 &&
    value.hours.every((hour) => {
      if (!Number.isInteger(hour.day) || hour.day < 1 || hour.day > 7 || days.has(hour.day))
        return false;
      days.add(hour.day);
      const clock = /^(?:[01]\d|2[0-3]):[0-5]\d(?::00)?$/;
      return (
        clock.test(hour.from) &&
        clock.test(hour.to) &&
        hour.from.slice(0, 5) !== hour.to.slice(0, 5)
      );
    })
  );
}
export function directionsURL(value: Coordinates): string {
  if (!validCoordinates(value)) throw new Error('Invalid coordinates');
  return (
    'https://www.google.com/maps/dir/?api=1&destination=' +
    encodeURIComponent(value.latitude + ',' + value.longitude)
  );
}
export function phoneURL(phone: string): string {
  if (!/^[+0-9() .-]{5,40}$/.test(phone)) throw new Error('Invalid phone');
  return 'tel:' + phone.replace(/[() .-]/g, '');
}

/** List cards use the server-ranked nearest branch; map cards use the tapped branch. */
export function displayClinic(doctor: DoctorListing, view: 'list' | 'map', selected?: string) {
  return view === 'map'
    ? (doctor.clinics.find((clinic) => clinic.id === selected) ?? doctor.clinic)
    : doctor.clinic;
}
