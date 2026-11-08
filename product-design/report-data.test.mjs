import assert from "node:assert/strict";
import test from "node:test";
import {
  reportPeriods,
  reportCourses,
  reportOccurrences,
  occurrencesInPeriod,
  summarize,
} from "./report-data.mjs";

test("complete weekly fixture reconciles across statuses, days and prescription courses", () => {
  const events = occurrencesInPeriod(reportOccurrences(), reportPeriods[0]);
  const total = summarize(events);
  assert.deepEqual(total, {
    scheduled: 16,
    taken: 6,
    late: 2,
    missed: 1,
    skipped: 1,
    pending: 3,
    cancelled: 3,
    evaluated: 10,
    confirmed: 8,
    percentage: 80,
  });
  assert.equal(new Set(events.map((event) => event.id)).size, events.length);
  const days = [...new Set(events.map((event) => event.date))];
  for (const key of [
    "scheduled",
    "taken",
    "late",
    "missed",
    "skipped",
    "pending",
    "cancelled",
    "evaluated",
    "confirmed",
  ]) {
    assert.equal(
      days.reduce(
        (n, date) =>
          n + summarize(events.filter((event) => event.date === date))[key],
        0,
      ),
      total[key],
    );
    assert.equal(
      reportCourses.reduce(
        (n, course) =>
          n +
          summarize(events.filter((event) => event.course === course.id))[key],
        0,
      ),
      total[key],
    );
  }
  assert.ok(
    events.every((event) =>
      reportCourses.some((course) => course.id === event.course),
    ),
  );
  assert.ok(
    events
      .filter((event) => event.status === "taken" || event.status === "late")
      .every((event) => event.takenAt),
  );
  assert.ok(
    events.every((event) => {
      const course = reportCourses.find((course) => course.id === event.course);
      return event.date >= course.start && event.date <= course.end;
    }),
  );
  assert.ok(
    events
      .filter((event) => event.course === "RX-1036")
      .every((event) => event.date >= "2026-10-19"),
  );
});
test("accepted intake and skip differ; an offline intent is excluded until accepted", () => {
  const base = summarize(reportOccurrences());
  assert.deepEqual(summarize(reportOccurrences("queued")), base);
  const taken = summarize(reportOccurrences("taken"));
  assert.equal(taken.confirmed, 9);
  assert.equal(taken.evaluated, 11);
  assert.equal(taken.percentage, 81.82);
  const skipped = summarize(reportOccurrences("skipped"));
  assert.equal(skipped.confirmed, 8);
  assert.equal(skipped.evaluated, 11);
  assert.equal(skipped.skipped, 2);
  assert.equal(skipped.missed, 1);
});
test("no evaluated doses means unknown percentage, including pending-only and empty periods", () => {
  const events = reportOccurrences();
  const today = summarize(occurrencesInPeriod(events, reportPeriods[1]));
  assert.equal(today.scheduled, 3);
  assert.equal(today.evaluated, 0);
  assert.equal(today.percentage, null);
  for (const period of reportPeriods.slice(2))
    assert.equal(
      summarize(occurrencesInPeriod(events, period)).percentage,
      null,
    );
  assert.equal(
    summarize(events.filter((event) => event.status === "cancelled"))
      .percentage,
    null,
  );
  assert.throws(() => summarize([{ status: "queued" }]));
});
