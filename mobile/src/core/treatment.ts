type ValidationCode =
  | 'invalidTreatmentDates'
  | 'drugCount'
  | 'drugRequired'
  | 'drugDuration'
  | 'scheduleCount'
  | 'scheduleTimeInvalid'
  | 'scheduleWeekdays';
export class TreatmentValidationError extends Error {
  readonly code: ValidationCode;
  constructor(code: ValidationCode) {
    super(code);
    this.code = code;
  }
}
export type DraftSchedule = {
  time: string;
  frequency: 'daily' | 'specific_days' | 'as_needed';
  days: number[];
};
export type DraftMedication = {
  key: string;
  drugName: string;
  dosage: string;
  instructions: string;
  totalDays: string;
  schedules: DraftSchedule[];
};
export function legacyAsNeededTime(schedules: DraftSchedule[], index: number): string {
  const used = new Set(schedules.filter((_, i) => i !== index).map((slot) => slot.time));
  const current = schedules[index].time;
  if (/^([01]\d|2[0-3]):[0-5]\d$/.test(current) && !used.has(current)) return current;
  for (let minute = 0; minute < 1440; minute++) {
    const time =
      String(Math.floor(minute / 60)).padStart(2, '0') + ':' + String(minute % 60).padStart(2, '0');
    if (!used.has(time)) return time;
  }
  throw new TreatmentValidationError('scheduleCount');
}
export function normalizeDigits(value: string): string {
  return value
    .replace(/[٠-٩]/g, (char) => String(char.charCodeAt(0) - 0x660))
    .replace(/[۰-۹]/g, (char) => String(char.charCodeAt(0) - 0x6f0));
}
export function treatmentBody(
  patientId: string,
  diagnosis: string,
  startDate: string,
  endDate: string,
  drugs: DraftMedication[],
) {
  const validDate = (date: string) =>
    /^\d{4}-\d{2}-\d{2}$/.test(date) &&
    Number.isFinite(Date.parse(date + 'T00:00:00Z')) &&
    new Date(date + 'T00:00:00Z').toISOString().slice(0, 10) === date;
  if (
    !patientId ||
    !validDate(startDate) ||
    (endDate && (!validDate(endDate) || endDate < startDate))
  )
    throw new TreatmentValidationError('invalidTreatmentDates');
  if (!drugs.length || drugs.length > 10) throw new TreatmentValidationError('drugCount');
  return {
    patientId,
    diagnosis: diagnosis.trim() || null,
    startDate,
    endDate: endDate || null,
    medications: drugs.map((drug) => {
      if (!drug.drugName.trim() || !drug.dosage.trim())
        throw new TreatmentValidationError('drugRequired');
      const total = drug.totalDays.trim() ? Number(normalizeDigits(drug.totalDays)) : null;
      if (total !== null && (!Number.isInteger(total) || total < 1 || total > 3650))
        throw new TreatmentValidationError('drugDuration');
      const times = new Set<string>();
      if (!drug.schedules.length || drug.schedules.length > 6)
        throw new TreatmentValidationError('scheduleCount');
      const schedules = drug.schedules.map((slot) => {
        if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(slot.time) || times.has(slot.time))
          throw new TreatmentValidationError('scheduleTimeInvalid');
        times.add(slot.time);
        if (slot.frequency === 'specific_days' && !slot.days.length)
          throw new TreatmentValidationError('scheduleWeekdays');
        return {
          time: slot.time + ':00',
          frequency: slot.frequency,
          days: slot.frequency === 'specific_days' ? [...slot.days].sort((a, b) => a - b) : [],
        };
      });
      return {
        drugName: drug.drugName.trim(),
        dosage: drug.dosage.trim(),
        instructions: drug.instructions.trim() || null,
        totalDays: total,
        schedules,
      };
    }),
  };
}
