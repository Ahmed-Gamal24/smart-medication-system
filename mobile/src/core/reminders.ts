import type { Occurrence } from './types';

export type ReminderRule = {
  scheduleId: string;
  time: string;
  frequency: 'daily' | 'specific_days';
  days: number[];
  startDate: string;
  endDate: string | null;
  notBefore: string;
  drugName?: string;
  dosage?: string;
};
export type ReminderPlan = {
  patientId: string;
  timezone: string;
  generatedAt: string;
  rules: ReminderRule[];
  dismissals: { scheduleId: string; localDate: string }[];
  iosNotifications: { scheduleId: string; localDate: string; at: string }[];
  iosRepeats: ReminderRule[];
  iosRequiresPush: boolean;
};
export type ReminderErrorCode =
  | 'remindersNativeBuild'
  | 'remindersExactAccess'
  | 'remindersRequirePush'
  | 'remindersChannelDisabled'
  | 'remindersUnavailable';
export class ReminderError extends Error {
  code: ReminderErrorCode;
  constructor(code: ReminderErrorCode) {
    super(code);
    this.code = code;
  }
}
export function iosRequests(plan: ReminderPlan) {
  if (plan.iosRequiresPush) throw new ReminderError('remindersRequirePush');
  const dates = plan.iosNotifications.map((n) => ({
    id: `dose-${n.scheduleId}-${n.localDate}`,
    scheduleId: n.scheduleId,
    localDate: n.localDate,
    at: n.at,
  }));
  const repeats = plan.iosRepeats.flatMap((rule) =>
    (rule.frequency === 'daily' ? [null] : rule.days).map((day) => ({
      id: `repeat-${rule.scheduleId}-${day ?? 'daily'}`,
      scheduleId: rule.scheduleId,
      // Server ISO Monday=1 -> Apple/Expo Sunday=1.
      weekday: day === null ? undefined : (day % 7) + 1,
      hour: Number(rule.time.slice(0, 2)),
      minute: Number(rule.time.slice(3, 5)),
      second: Number(rule.time.slice(6, 8)) || 0,
    })),
  );
  if (dates.length + repeats.length > 60) throw new ReminderError('remindersRequirePush');
  return { dates, repeats };
}
export function dismissalFor(dose: Pick<Occurrence, 'scheduleId' | 'localDate' | 'patientId'>) {
  return { owner: dose.patientId, schedule: dose.scheduleId, date: dose.localDate };
}
