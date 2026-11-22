import type { Role } from './types';
export type Destination =
  | 'reauthenticate'
  | 'discover'
  | 'doctor-public'
  | 'clinics'
  | 'clinic-edit'
  | 'today'
  | 'treatment'
  | 'box'
  | 'team'
  | 'inbox'
  | 'account'
  | 'history'
  | 'patients'
  | 'patient'
  | 'profile'
  | 'settings'
  | 'professional'
  | 'record'
  | 'prescription'
  | 'medicine'
  | 'compose'
  | 'personal'
  | 'visit'
  | 'visit-detail'
  | 'request'
  | 'help'
  | 'versions'
  | 'patient-code';
export type RouteParams = {
  relationId?: string;
  doctorId?: string;
  preview?: boolean;
  clinicId?: string;
  patientId?: string;
  patientName?: string;
  prescriptionId?: string;
  medicationId?: string;
  visitId?: string;
  returnTo?: Destination;
};
export type Route = RouteParams & { name: Destination; key: string };
export type Navigate = (
  destination: Destination,
  params?: RouteParams,
  options?: { replace?: boolean },
) => void;
export function rootDestinations(role: Role): Destination[] {
  return role === 'doctor'
    ? ['patients', 'account']
    : role === 'caregiver'
      ? ['patients', 'inbox', 'account']
      : role === 'patient'
        ? ['today', 'treatment', 'discover', 'account']
        : role === 'doctor_pending'
          ? ['professional', 'account']
          : ['account'];
}
export function navigationStep(stack: Route[], role: Role, next: Route, replace = false): Route[] {
  if (rootDestinations(role).includes(next.name) && !next.patientId) return [next];
  return [...(replace ? stack.slice(0, -1) : stack), next];
}
