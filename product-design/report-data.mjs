/* Complete fictional occurrence set for the design reference, never API data.
 * Production totals must come from /api/adherence-summary, not a capped list.
 */
export const reportPeriods = [
  { id: "week", from: "2026-10-13", to: "2026-10-19" },
  { id: "today", from: "2026-10-19", to: "2026-10-19" },
  { id: "previous", from: "2026-10-06", to: "2026-10-12" },
  { id: "week3", from: "2026-09-29", to: "2026-10-05" },
  { id: "week4", from: "2026-09-22", to: "2026-09-28" },
];
export const reportCourses = [
  {
    id: "RX-1024",
    name: "Samplecillin",
    dose: "500 mg",
    author: "omar",
    start: "2026-10-13",
    end: "2026-10-18",
  },
  {
    id: "RX-1019",
    name: "Sample Vitamin",
    dose: "1 tablet",
    author: "hala",
    start: "2026-10-16",
    end: "2026-10-29",
  },
  {
    id: "RX-1036",
    name: "Samplecillin",
    dose: "500 mg",
    author: "omar",
    start: "2026-10-19",
    end: "2026-10-25",
  },
];
export function reportOccurrences(acceptedToday) {
  const events = [
    ["13", "08:00", "taken", "08:09"],
    ["13", "20:00", "taken", "20:04"],
    ["14", "08:00", "late", "10:15"],
    ["14", "20:00", "missed"],
    ["15", "08:00", "taken", "08:07"],
    ["15", "20:00", "skipped"],
    ["16", "08:00", "late", "09:40"],
    ["16", "20:00", "taken", "20:10"],
    ["17", "08:00", "taken", "08:11"],
    ["17", "20:00", "cancelled"],
    ["18", "08:00", "cancelled"],
    ["18", "20:00", "cancelled"],
  ].map(([day, time, status, takenAt]) => ({
    date: "2026-10-" + day,
    time,
    status,
    takenAt,
    course: "RX-1024",
  }));
  events.push(
    {
      date: "2026-10-16",
      time: "14:00",
      status: "taken",
      takenAt: "14:05",
      course: "RX-1019",
    },
    {
      date: "2026-10-19",
      time: "08:00",
      status: ["taken", "skipped"].includes(acceptedToday)
        ? acceptedToday
        : "pending",
      takenAt: acceptedToday === "taken" ? "08:12" : undefined,
      course: "RX-1036",
    },
    { date: "2026-10-19", time: "14:00", status: "pending", course: "RX-1019" },
    { date: "2026-10-19", time: "20:00", status: "pending", course: "RX-1036" },
  );
  return events.map((event) => ({
    ...event,
    id: event.course + ":" + event.date + ":" + event.time,
  }));
}
export function occurrencesInPeriod(events, period) {
  return events.filter(
    (event) => event.date >= period.from && event.date <= period.to,
  );
}
export function summarize(events) {
  const result = {
    scheduled: events.length,
    taken: 0,
    late: 0,
    missed: 0,
    skipped: 0,
    pending: 0,
    cancelled: 0,
  };
  for (const event of events) {
    if (!Object.hasOwn(result, event.status) || event.status === "scheduled")
      throw new Error("Unknown fixture status");
    result[event.status]++;
  }
  result.evaluated =
    result.taken + result.late + result.missed + result.skipped;
  result.confirmed = result.taken + result.late;
  result.percentage = result.evaluated
    ? Math.round((result.confirmed * 10000) / result.evaluated) / 100
    : null;
  return result;
}
