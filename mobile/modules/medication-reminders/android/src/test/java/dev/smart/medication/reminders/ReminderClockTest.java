package dev.smart.medication.reminders;

import java.time.*;
import java.util.*;

/** Dependency-free JVM checks of the exact recurrence calculator used by the receiver. */
public final class ReminderClockTest {
    private static int checks;
    private static void same(Object actual, Object expected) {
        checks++;
        if (!Objects.equals(actual, expected))
            throw new AssertionError("Expected " + expected + ", got " + actual);
    }
    private static Instant next(String time, Set<Integer> days, String start, String end,
        String notBefore, String zone, String after, String delivered) {
        return ReminderClock.next(LocalTime.parse(time), days, LocalDate.parse(start),
            end == null ? null : LocalDate.parse(end), Instant.parse(notBefore), ZoneId.of(zone),
            Instant.parse(after), delivered == null ? null : LocalDate.parse(delivered));
    }
    public static void main(String[] args) {
        String old = "2026-01-01T00:00:00Z";
        same(next("08:00", Set.of(), "2026-01-01", null, old, "UTC", "2026-10-19T10:00:00Z", null),
            Instant.parse("2026-10-20T08:00:00Z"));
        Instant previous = Instant.parse("2026-10-19T10:00:00Z");
        for (int i = 0; i < 730; i++) {
            Instant due = ReminderClock.next(LocalTime.of(8, 0), Set.of(), LocalDate.of(2026, 1, 1),
                null, Instant.parse(old), ZoneId.of("Africa/Cairo"), previous, null);
            if (due == null || !due.isAfter(previous))
                throw new AssertionError("Recurrence stopped");
            same(due.atZone(ZoneId.of("Africa/Cairo")).getHour(), 8);
            previous = due;
        }
        same(next("08:00", Set.of(1, 3), "2026-01-01", null, old, "UTC", "2026-10-19T10:00:00Z",
                 null),
            Instant.parse("2026-10-21T08:00:00Z"));
        same(next("08:00", Set.of(), "2026-10-25", "2026-10-26", old, "UTC", "2026-10-19T10:00:00Z",
                 null),
            Instant.parse("2026-10-25T08:00:00Z"));
        same(next("08:00", Set.of(), "2026-01-01", "2026-10-20", old, "UTC", "2026-10-20T08:00:00Z",
                 null),
            null);
        same(next("08:00", Set.of(), "2026-01-01", "2026-10-20", old, "UTC", "2026-10-19T08:00:00Z",
                 null),
            Instant.parse("2026-10-20T08:00:00Z"));
        same(next("08:00", Set.of(), "2026-01-01", null, "2026-10-20T09:00:00Z", "UTC",
                 "2026-10-19T10:00:00Z", null),
            Instant.parse("2026-10-21T08:00:00Z"));
        same(next("02:30", Set.of(), "2026-01-01", null, old, "Europe/Berlin",
                 "2026-03-28T23:00:00Z", null),
            Instant.parse("2026-03-29T01:30:00Z"));
        same(next("02:30", Set.of(), "2026-01-01", null, old, "Europe/Berlin",
                 "2026-10-24T22:00:00Z", null),
            Instant.parse("2026-10-25T00:30:00Z"));
        // The second 02:30 in a fall overlap does not manufacture a second dose.
        same(next("02:30", Set.of(), "2026-01-01", null, old, "Europe/Berlin",
                 "2026-10-25T00:40:00Z", null),
            Instant.parse("2026-10-26T01:30:00Z"));
        // Clock rollback and a dismissed dose never re-notify the same local date.
        same(next("08:00", Set.of(), "2026-01-01", null, old, "UTC", "2026-10-19T07:00:00Z",
                 "2026-10-19"),
            Instant.parse("2026-10-20T08:00:00Z"));
        // A future course is scheduled without visiting every intervening day.
        same(next("08:00", Set.of(7), "2036-10-19", null, old, "UTC", "2026-10-19T10:00:00Z", null),
            Instant.parse("2036-10-19T08:00:00Z"));
        same(ReminderClock.due(LocalTime.of(8, 10), Set.of(), LocalDate.of(2026, 1, 1), null,
                 Instant.parse(old), ZoneId.of("UTC"), Instant.parse("2026-10-19T08:05:00Z"),
                 Instant.parse("2026-10-19T08:14:00Z"), null),
            Instant.parse("2026-10-19T08:10:00Z"));
        same(ReminderClock.due(LocalTime.of(8, 15), Set.of(), LocalDate.of(2026, 1, 1), null,
                 Instant.parse(old), ZoneId.of("UTC"), Instant.parse("2026-10-19T08:05:00Z"),
                 Instant.parse("2026-10-19T08:14:00Z"), null),
            null);
        System.out.println("PASS: " + checks + " native recurrence assertions");
    }
}
