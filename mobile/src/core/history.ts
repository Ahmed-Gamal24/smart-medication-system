import { addDays, validDate } from './dates.ts';
import type { Occurrence } from './types.ts';

export type DoseFilter = 'all' | Occurrence['status'];
export const doseFilters: DoseFilter[] = [
  'all',
  'taken',
  'late',
  'missed',
  'skipped',
  'pending',
  'cancelled',
];

// Four seven-day pages stay inside the API's 31-day history boundary.
export function historyWindow(today: string, page: number) {
  if (!validDate(today) || !Number.isInteger(page) || page < 0 || page > 3)
    throw new RangeError('Invalid history window');
  const to = addDays(today, -7 * page);
  const from = addDays(to, -6);
  return { from, to, days: Array.from({ length: 7 }, (_, index) => addDays(from, index)) };
}

export function filterHistory(doses: Occurrence[], filter: DoseFilter): Occurrence[] {
  return doses
    .filter((dose) => filter === 'all' || dose.status === filter)
    .sort(
      (a, b) => Date.parse(a.scheduledAt) - Date.parse(b.scheduledAt) || a.id.localeCompare(b.id),
    );
}
