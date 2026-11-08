package dev.smart.medication.app.doses;

import dev.smart.medication.app.auth.security.AccessPolicy;
import dev.smart.medication.app.auth.security.CurrentUser;
import dev.smart.medication.app.common.AuditService;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.time.*;
import java.util.Map;
import java.util.UUID;

/** Reminder selection belongs to the patient and never edits clinical prescription content. */
@RestController
@RequestMapping("/api/treatments/{id}/reminders")
public class PrescriptionReminders {
    public record Selection(@NotNull Boolean enabled) {}
    public record Preference(UUID prescriptionId, boolean enabled, OffsetDateTime enabledAt) {}

    private final JdbcTemplate jdbc;
    private final CurrentUser current;
    private final DosePlanner planner;
    private final AuditService audit;
    private final Clock clock;

    public PrescriptionReminders(JdbcTemplate jdbc, CurrentUser current, DosePlanner planner,
            AuditService audit, Clock clock) {
        this.jdbc = jdbc; this.current = current; this.planner = planner; this.audit = audit; this.clock = clock;
    }

    @PutMapping
    @Transactional
    public Preference select(@PathVariable UUID id, @Valid @RequestBody Selection selection) {
        current.requireRole("patient");
        current.requireVerifiedEmail();
        UUID patient = current.id();
        jdbc.queryForObject("select id from users where id=? for update", UUID.class, patient);
        jdbc.queryForObject("select pg_advisory_xact_lock(hashtextextended(?,0))", Object.class,
                "dose-plan:" + patient);
        var rows = jdbc.queryForList("select * from prescriptions where id=? and patient_id=? for update", id, patient);
        if (rows.isEmpty()) throw AccessPolicy.notFound();
        var rx = rows.getFirst();
        boolean enabled = Boolean.TRUE.equals(rx.get("reminders_enabled"));
        OffsetDateTime enabledAt = rx.get("reminders_enabled_at") == null ? null
                : jdbc.queryForObject("select reminders_enabled_at from prescriptions where id=?", (row, n) -> row.getObject(1, OffsetDateTime.class), id);
        LocalDate today = LocalDate.now(clock.withZone(planner.timezone(patient)));
        if (selection.enabled() && !enabled) {
            if (!"active".equals(rx.get("status")) || !Boolean.TRUE.equals(jdbc.queryForObject("""
                    select exists(select 1 from medications m join medication_schedules s on s.medication_id=m.id
                    join prescriptions p on p.id=m.prescription_id where p.id=? and m.is_active and s.is_active
                    and s.frequency<>'as_needed' and (s.frequency='daily' or exists(select 1 from schedule_days d where d.schedule_id=s.id))
                    and (p.end_date is null or p.end_date>=?) and (m.total_days is null or p.start_date+m.total_days>?) )
                    """, Boolean.class, id, today, today)))
                throw new ResponseStatusException(HttpStatus.CONFLICT, "This prescription has no current or future timed medicines");
            enabledAt = clock.instant().truncatedTo(java.time.temporal.ChronoUnit.MICROS).atOffset(ZoneOffset.UTC);
        }
        if (enabled != selection.enabled()) {
            jdbc.update("update prescriptions set reminders_enabled=?,reminders_enabled_at=? where id=?",
                    selection.enabled(), enabledAt, id);
            if (!selection.enabled()) {
                jdbc.update("update dose_occurrences set status='cancelled' where prescription_id=? and status='pending'", id);
                jdbc.update("""
                        update push_jobs j set state='cancelled',error_code='PrescriptionRemindersDisabled',locked_until=null
                        where j.state not in('sent','failed','cancelled') and exists(
                          select 1 from dose_notification_events e join dose_occurrences o on o.id=e.occurrence_id
                          where e.notification_id=j.notification_id and o.prescription_id=?)
                        """, id);
            }
            audit.record(selection.enabled() ? "PRESCRIPTION_REMINDERS_ENABLED" : "PRESCRIPTION_REMINDERS_DISABLED",
                    patient, patient, Map.of("prescriptionId", id));
        }
        planner.plan(patient, today, today.plusDays(7));
        return new Preference(id, selection.enabled(), enabledAt);
    }
}
