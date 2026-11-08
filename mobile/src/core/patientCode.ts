const patientIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const prefix = 'smartmedication://patient/';

// A locator only. Scanning never grants access or accepts consent on a patient's behalf.
export function patientCode(patientId: string): string {
  if (!patientIdPattern.test(patientId)) throw new Error('Invalid patient identifier');
  return prefix + patientId.toLowerCase();
}

export function parsePatientCode(value: string): string | null {
  const text = value.trim();
  if (text.length > 128) return null;
  const candidate = text.startsWith(prefix) ? text.slice(prefix.length) : text;
  return patientIdPattern.test(candidate) ? candidate.toLowerCase() : null;
}
