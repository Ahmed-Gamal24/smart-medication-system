import { normalizeDigits } from './treatment.ts';

export type DayPeriod = 'am' | 'pm';

// Keep API and reminder times in 24-hour form; only the editor and labels use 12 hours.
export function clockTime12(value: string): { time: string; period: DayPeriod } | null {
  if (!/^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(value)) return null;
  const hour = Number(value.slice(0, 2));
  return {
    time: `${hour % 12 || 12}:${value.slice(3, 5)}`,
    period: hour < 12 ? 'am' : 'pm',
  };
}

export function clockTime24(value: string, period: DayPeriod): string | null {
  const time = normalizeDigits(value.trim());
  if (!/^(0?[1-9]|1[0-2]):[0-5]\d$/.test(time)) return null;
  const [hour, minute] = time.split(':');
  return `${String((Number(hour) % 12) + (period === 'pm' ? 12 : 0)).padStart(2, '0')}:${minute}`;
}

export function displayTime(value: string, language: 'ar' | 'en'): string {
  const clock = clockTime12(value);
  if (!clock) return value;
  const period =
    language === 'ar' ? (clock.period === 'am' ? 'صباحًا' : 'مساءً') : clock.period.toUpperCase();
  return `${clock.time} ${period}`;
}
