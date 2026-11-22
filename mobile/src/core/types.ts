export type Role = 'patient' | 'caregiver' | 'doctor_pending' | 'doctor' | 'admin';
export type Session = {
  reauthenticationRequired?: boolean;
  accessToken: string;
  refreshToken: string;
  tokenType: 'Bearer';
  expiresIn: number;
  refreshExpiresIn: number;
  userId: string;
  role: Role;
  emailVerified: boolean;
};
export type User = {
  id: string;
  fullName: string;
  email: string;
  phone?: string;
  role: Role;
  emailVerified: boolean;
  preferredLanguage: 'en' | 'ar';
};
export type PatientProfile = {
  id: string;
  userId: string;
  timezone: string;
  dateOfBirth?: string | null;
  gender?: 'male' | 'female' | null;
  bloodType?: string | null;
  medicalHistory?: string | null;
  emergencyContactName?: string | null;
  emergencyContactPhone?: string | null;
};
export type Occurrence = {
  id: string;
  patientId: string;
  prescriptionId: string;
  medicationId: string;
  scheduleId: string;
  localDate: string;
  scheduledAt: string;
  timezone: string;
  drugName: string;
  dosage: string;
  instructions?: string;
  status: 'pending' | 'taken' | 'late' | 'missed' | 'skipped' | 'cancelled';
  takenAt?: string;
};
export type Confirmation = { eventId: string; status: 'taken' | 'skipped'; takenAt?: string };
export type AlarmDose = { scheduleId: string; localDate: string; scheduledAt: string };
export type QueuedConfirmation = {
  body: Confirmation;
  createdAt: string;
  failureStatus?: number;
} & ({ occurrenceId: string; alarm?: never } | { occurrenceId?: never; alarm: AlarmDose });
export type ClinicalRelation = {
  id: string;
  doctorId: string;
  patientId: string;
  doctorName: string;
  patientName: string;
  status: string;
};
export type CaregiverRelation = {
  caregiverName?: string;
  patientName?: string;
  id: string;
  caregiverUserId: string;
  patientUserId: string;
  status: string;
  relationType?: string;
  canReceiveAlerts: boolean;
};
export type Prescription = {
  id: string;
  doctorId: string | null;
  patientId: string;
  diagnosis?: string;
  notes?: string;
  startDate: string;
  endDate?: string;
  status: string;
};
export type Medication = {
  id: string;
  prescriptionId: string;
  drugName: string;
  dosage: string;
  instructions?: string;
  active: boolean;
};
export type Notification = {
  doctorRelationId?: string | null;
  id: string;
  type: string;
  title: string;
  body?: string;
  message: string;
  read: boolean;
  sentAt: string;
};
export type Adherence = {
  evaluated: number;
  taken: number;
  late: number;
  missed: number;
  skipped: number;
  pending: number;
  confirmedPercentage: number | null;
  cancelled: number;
};
export interface PrivateStorage {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
}
export type Treatment = Prescription & {
  remindersEnabled: boolean;
  patientName: string;
  doctorName: string | null;
  doctorSpecialty?: string | null;
  source: 'doctor' | 'personal';
  reportedPrescriber?: string | null;
  replacesId?: string | null;
  medications: (Medication & {
    assignable: boolean;
    totalDays?: number | null;
    schedules: {
      id: string;
      time: string;
      frequency: 'daily' | 'specific_days' | 'as_needed';
      days: number[];
    }[];
  })[];
};
export type SmartBox = {
  id: string;
  deviceSerialNumber: string;
  deviceName?: string;
  paired: boolean;
  online: boolean;
  lastSeenAt?: string;
};
export type Pairing = {
  assetId: string;
  boxId: string;
  serial: string;
  pairingRevision: number;
  slotCount: number;
};
export type Compartment = {
  drugName?: string;
  dosage?: string;
  id: string;
  boxId: string;
  medicationId: string | null;
  compartmentNumber: number;
  locked: boolean;
};

export type Visit = {
  id: string;
  patientId: string;
  visitedOn: string;
  reportedDoctor: string;
  place?: string;
  notes?: string;
  prescriptionId?: string;
  createdAt: string;
};
export type DoseCounts = Pick<
  Adherence,
  'taken' | 'late' | 'missed' | 'skipped' | 'pending' | 'cancelled'
>;
export type DoseReport = {
  summary: Adherence;
  courses: {
    prescriptionId: string;
    medicationId: string;
    drugName: string;
    dosage: string;
    source: 'doctor' | 'personal';
    doctorName: string | null;
    startDate: string;
    endDate?: string;
    counts: DoseCounts;
  }[];
  days: { date: string; counts: DoseCounts }[];
};
