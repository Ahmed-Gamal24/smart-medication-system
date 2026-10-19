export function localDate(date: Date, timezone: string): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const part = (kind: string) => parts.find((value) => value.type === kind)!.value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}
export function addDays(date: string, days: number): string {
  const result = new Date(date + 'T12:00:00Z');
  result.setUTCDate(result.getUTCDate() + days);
  return result.toISOString().slice(0, 10);
}

export function validDate(date: string): boolean {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(date) &&
    Number.isFinite(Date.parse(date + 'T00:00:00Z')) &&
    new Date(date + 'T00:00:00Z').toISOString().slice(0, 10) === date
  );
}

// Calendar labels must not move to another day in the device's timezone.
export function displayDate(date: string, language: 'en' | 'ar', weekday = false): string {
  return new Date(date + 'T12:00:00Z').toLocaleDateString(language, {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'short',
    year: weekday ? undefined : 'numeric',
    weekday: weekday ? 'short' : undefined,
  });
}
