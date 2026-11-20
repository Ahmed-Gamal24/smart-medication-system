package dev.smart.medication.app.doses;

import dev.smart.medication.app.auth.security.CurrentUser;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.time.*;
import java.util.*;

/** A complete, patient-owned recurrence snapshot, independent of the occurrence browser's caps. */
@RestController
@RequestMapping("/api/reminder-plan")
public class ReminderPlanController {
    public record Rule(UUID scheduleId, String time, String frequency, List<Integer> days,
                       LocalDate startDate, LocalDate endDate, Instant notBefore,
                       String drugName, String dosage) {}
    public record Dismissal(UUID scheduleId, LocalDate localDate) {}
    public record Notice(UUID scheduleId, LocalDate localDate, Instant at) {}
    public record Plan(UUID patientId, String timezone, Instant generatedAt, List<Rule> rules,
                       List<Dismissal> dismissals, List<Notice> iosNotifications, List<Rule> iosRepeats, boolean iosRequiresPush) {}
    private final JdbcTemplate jdbc;
    private final CurrentUser current;
    private final DosePlanner planner;
    private final Clock clock;

    public ReminderPlanController(JdbcTemplate jdbc, CurrentUser current, DosePlanner planner, Clock clock) {
        this.jdbc = jdbc; this.current = current; this.planner = planner; this.clock = clock;
    }

    @GetMapping
    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public Plan get() {
        current.requireRole("patient");
        current.requireVerifiedEmail();
        UUID patient = current.id();
        ZoneId zone = planner.timezone(patient);
        Instant now = clock.instant();
        var cutovers = jdbc.query("select timezone_changed_at from patient_profiles where user_id=?",
                (row, n) -> row.getObject(1, OffsetDateTime.class), patient);
        Instant cutover = cutovers.isEmpty() || cutovers.getFirst() == null ? Instant.MIN : cutovers.getFirst().toInstant();
        LocalDate today = now.atZone(zone).toLocalDate();
        var rules = jdbc.query("""
                select s.id,s.scheduled_time,s.frequency,greatest(s.planning_starts_at,p.reminders_enabled_at) as planning_starts_at,p.start_date,p.end_date,m.total_days,m.drug_name,m.dosage
                from medication_schedules s join medications m on m.id=s.medication_id
                join prescriptions p on p.id=m.prescription_id
                where p.patient_id=? and p.status='active' and p.reminders_enabled and m.is_active and s.is_active
                  and s.frequency<>'as_needed' order by s.id limit 513
                """, (row, n) -> {
                    LocalDate start = row.getObject("start_date", LocalDate.class);
                    LocalDate end = row.getObject("end_date", LocalDate.class);
                    Integer duration = (Integer) row.getObject("total_days");
                    if (duration != null) {
                        LocalDate medicineEnd = start.plusDays(duration - 1L);
                        if (end == null || medicineEnd.isBefore(end)) end = medicineEnd;
                    }
                    Instant created = row.getObject("planning_starts_at", OffsetDateTime.class).toInstant();
                    UUID id = row.getObject("id", UUID.class);
                    return new Rule(id, row.getObject("scheduled_time", LocalTime.class).toString(),
                            row.getString("frequency"), jdbc.query("select day_of_week from schedule_days where schedule_id=? order by day_of_week",
                            (day, index) -> day.getInt(1), id), start, end, created.isAfter(cutover) ? created : cutover,
                            row.getString("drug_name"), row.getString("dosage"));
                }, patient);
        if (rules.size() > 512) throw new ResponseStatusException(HttpStatus.CONFLICT, "Reminder plan exceeds device capacity");
        rules = rules.stream()
                .filter(rule -> rule.endDate() == null || !rule.endDate().isBefore(today))
                .filter(rule -> "daily".equals(rule.frequency()) || !rule.days().isEmpty()).toList();
        var dismissed = jdbc.query("""
                select schedule_id,local_date from dose_occurrences where patient_id=?
                  and status in ('taken','late','skipped') and local_date>=? order by local_date,schedule_id
                """, (row, n) -> new Dismissal(row.getObject(1, UUID.class), row.getObject(2, LocalDate.class)), patient, today.minusDays(7));
        // iOS local delivery must cover the entire remaining finite course. Never silently
        // truncate a long/indefinite course to a rolling list or repeat beyond its end.
        List<Notice> notices = new ArrayList<>();
        boolean requiresPush = false;
        List<Rule> repeats = new ArrayList<>();
        int repeatCount = 0;
        for (Rule rule : rules) {
            if (rule.endDate() == null) {
                if (rule.startDate().isAfter(today) || rule.notBefore().isAfter(now)) { requiresPush = true; break; }
                repeats.add(rule);
                repeatCount += "daily".equals(rule.frequency()) ? 1 : rule.days().size();
                if (repeatCount + notices.size() > 60) { requiresPush = true; break; }
                continue;
            }
            LocalDate date = rule.startDate().isAfter(today) ? rule.startDate() : today;
            LocalDate earliest = rule.notBefore().atZone(zone).toLocalDate();
            if (earliest.isAfter(date)) date = earliest;
            for (; !date.isAfter(rule.endDate()); date = date.plusDays(1)) {
                if ("specific_days".equals(rule.frequency()) && !rule.days().contains(date.getDayOfWeek().getValue())) {
                    if (rule.days().isEmpty()) break;
                    continue;
                }
                Instant at = DosePlanner.resolve(date, LocalTime.parse(rule.time()), zone).toInstant();
                if (!at.isAfter(now) || at.isBefore(rule.notBefore()) || dismissed.contains(new Dismissal(rule.scheduleId(), date))) continue;
                notices.add(new Notice(rule.scheduleId(), date, at));
                if (notices.size() + repeatCount > 60) { requiresPush = true; break; }
            }
            if (requiresPush) break;
        }
        if (requiresPush) { notices.clear(); repeats.clear(); }
        notices.sort(Comparator.comparing(Notice::at));
        return new Plan(patient, zone.getId(), now, rules, dismissed, notices, repeats, requiresPush);
    }
}
