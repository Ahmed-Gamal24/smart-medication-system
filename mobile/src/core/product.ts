import type { DoseCounts, Occurrence, QueuedConfirmation, Treatment } from './types.ts';
import { addDays } from './dates.ts';
import { matchesConfirmation } from './alarmConfirmations.ts';
export function medicationEnd(
  rx: Treatment,
  drug: Treatment['medications'][number],
): string | null {
  const duration = drug.totalDays ? addDays(rx.startDate, drug.totalDays - 1) : null;
  return duration && (!rx.endDate || duration < rx.endDate) ? duration : rx.endDate || null;
}
export function currentMedicines(treatments: Treatment[], today: string) {
  return treatments.flatMap((rx) =>
    rx.medications
      .filter(
        (drug) =>
          drug.active &&
          rx.status === 'active' &&
          rx.startDate <= today &&
          (!medicationEnd(rx, drug) || medicationEnd(rx, drug)! >= today),
      )
      .map((drug) => ({ rx, drug })),
  );
}
export function doseEligibility(dose: Occurrence, queued: QueuedConfirmation[], now = Date.now()) {
  const instant = Date.parse(dose.scheduledAt);
  // Keep future doses read-only, within the server's seven-day acceptance boundary.
  return (
    ['pending', 'missed'].includes(dose.status) &&
    Number.isFinite(instant) &&
    instant <= now &&
    instant >= now - 7 * 86400000 &&
    !queued.some((item) => matchesConfirmation(item, dose))
  );
}
export function countsSummary(counts: DoseCounts) {
  const confirmed = counts.taken + counts.late;
  const evaluated = confirmed + counts.missed + counts.skipped;
  return {
    confirmed,
    evaluated,
    percentage: evaluated ? Math.round((confirmed * 10000) / evaluated) / 100 : null,
  };
}
export function groupDoses(doses: Occurrence[], queued: QueuedConfirmation[], now = Date.now()) {
  const sorted = [...doses].sort((a, b) => Date.parse(a.scheduledAt) - Date.parse(b.scheduledAt));
  return {
    due: sorted.filter((dose) => doseEligibility(dose, queued, now)),
    upcoming: sorted.filter(
      (dose) =>
        ['pending', 'missed'].includes(dose.status) &&
        !doseEligibility(dose, queued, now) &&
        !queued.some((item) => matchesConfirmation(item, dose)),
    ),
    recorded: sorted.filter(
      (dose) =>
        !['pending', 'missed'].includes(dose.status) ||
        queued.some((item) => matchesConfirmation(item, dose)),
    ),
  };
}

// Editing creates a new plan from today while retaining an existing finite end.
export function personalRevisionDates(rx: Treatment, today: string) {
  const start = rx.startDate > today ? rx.startDate : today;
  const drug = rx.medications[0];
  const end = drug ? medicationEnd(rx, drug) : rx.endDate || null;
  const remainingDays =
    drug?.totalDays && end && end >= start
      ? Math.round((Date.parse(end + 'T12:00:00Z') - Date.parse(start + 'T12:00:00Z')) / 86400000) +
        1
      : drug?.totalDays || null;
  return { start, end, remainingDays };
}
