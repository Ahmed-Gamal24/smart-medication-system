package dev.smart.medication.reminders;

import java.time.*;
import java.util.Set;

/** Wall-clock recurrence, matching DosePlanner's gap-forward / earlier-overlap rule. */
public final class ReminderClock {
    private ReminderClock() {}
    public static Instant due(LocalTime time, Set<Integer> days, LocalDate start, LocalDate end,
        Instant notBefore, ZoneId zone, Instant alarmAt, Instant now, LocalDate lastDelivered) {
        Instant candidate =
            next(time, days, start, end, notBefore, zone, alarmAt.minusNanos(1), lastDelivered);
        return candidate != null && !candidate.isAfter(now) ? candidate : null;
    }
    public static Instant next(LocalTime time, Set<Integer> days, LocalDate start, LocalDate end,
        Instant notBefore, ZoneId zone, Instant after, LocalDate lastDelivered) {
        LocalDate date = after.atZone(zone).toLocalDate();
        if (start.isAfter(date))
            date = start;
        LocalDate earliest = notBefore.atZone(zone).toLocalDate();
        if (earliest.isAfter(date))
            date = earliest;
        if (lastDelivered != null && !lastDelivered.isBefore(date))
            date = lastDelivered.plusDays(1);
        // The next eligible weekday is within eight dates, including a passed time today.
        for (int i = 0; i < 8 && (end == null || !date.isAfter(end));
             i++, date = date.plusDays(1)) {
            if (!days.isEmpty() && !days.contains(date.getDayOfWeek().getValue()))
                continue;
            Instant due = date.atTime(time).atZone(zone).toInstant();
            if (due.isAfter(after) && !due.isBefore(notBefore))
                return due;
        }
        return null;
    }
}
