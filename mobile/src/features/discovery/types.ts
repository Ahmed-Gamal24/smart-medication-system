export type Coordinates = { latitude: number; longitude: number };
export type ClinicHours = { day: number; from: string; to: string };
export type Clinic = Coordinates & {
  id: string;
  name: string;
  governorate: string | null;
  area: string;
  address: string;
  phone: string;
  timezone: string;
  published: boolean;
  revision: number;
  hours: ClinicHours[];
};
export type ClinicWrite = Omit<Clinic, 'id' | 'governorate'> & { governorate: string };
export type Practice = {
  visible: boolean;
  name: string;
  specialty: string;
  bio?: string | null;
  clinics: Clinic[];
};
export type PublicDoctor = {
  id: string;
  name: string;
  specialty: string;
  bio?: string;
  clinics: Clinic[];
};
export type DoctorListing = {
  id: string;
  name: string;
  specialty: string;
  clinic: Clinic;
  clinics: Clinic[];
  clinicCount: number;
  distanceKm: number | null;
};
export type DirectoryPage = { items: DoctorListing[]; hasMore: boolean };
export type DirectoryFilters = {
  name: string;
  specialty: string;
  area: string;
  governorate?: string;
  location?: Coordinates;
};
