import { localDate, validDate } from './dates.ts';
import type { PatientProfile } from './types.ts';

export type ProfileDraft = {
  timezone: string;
  dateOfBirth: string;
  gender: '' | 'male' | 'female';
  bloodType: string;
  medicalHistory: string;
  emergencyContactName: string;
  emergencyContactPhone: string;
};
type ProfileValidationCode = 'invalidBirthDate' | 'invalidTimezone' | 'profileFieldTooLong';
export class ProfileValidationError extends Error {
  readonly code: ProfileValidationCode;
  constructor(code: ProfileValidationCode) {
    super(code);
    this.code = code;
  }
}
export function profileDraft(profile: PatientProfile | null): ProfileDraft {
  return {
    timezone:
      profile?.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone ?? 'Africa/Cairo',
    dateOfBirth: profile?.dateOfBirth ?? '',
    gender: profile?.gender ?? '',
    bloodType: profile?.bloodType ?? '',
    medicalHistory: profile?.medicalHistory ?? '',
    emergencyContactName: profile?.emergencyContactName ?? '',
    emergencyContactPhone: profile?.emergencyContactPhone ?? '',
  };
}
export function patientProfileBody(userId: string, draft: ProfileDraft, now = new Date()) {
  const timezone = draft.timezone.trim();
  try {
    if (!timezone) throw new Error();
    new Intl.DateTimeFormat('en', { timeZone: timezone }).format(now);
  } catch {
    throw new ProfileValidationError('invalidTimezone');
  }
  const dateOfBirth = draft.dateOfBirth.trim();
  if (dateOfBirth && (!validDate(dateOfBirth) || dateOfBirth > localDate(now, timezone)))
    throw new ProfileValidationError('invalidBirthDate');
  if (
    timezone.length > 255 ||
    draft.bloodType.trim().length > 50 ||
    draft.emergencyContactName.trim().length > 255 ||
    draft.emergencyContactPhone.trim().length > 255 ||
    draft.medicalHistory.length > 10000
  )
    throw new ProfileValidationError('profileFieldTooLong');
  // Only editable profile fields leave the client, including nulls to clear optional values.
  return {
    userId,
    timezone,
    dateOfBirth: dateOfBirth || null,
    gender: draft.gender || null,
    bloodType: draft.bloodType.trim() || null,
    medicalHistory: draft.medicalHistory.trim() || null,
    emergencyContactName: draft.emergencyContactName.trim() || null,
    emergencyContactPhone: draft.emergencyContactPhone.trim() || null,
  };
}
