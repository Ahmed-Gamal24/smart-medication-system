package dev.smart.medication.app.doses;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.*;
import java.util.UUID;

@Service
public class DoseLifecycle {
    private final JdbcTemplate jdbc;
    private final Clock clock;
    private final Duration grace;

    public DoseLifecycle(
            JdbcTemplate jdbc, Clock clock, @Value("${app.doses.late-after:60m}") Duration grace) {
        this.jdbc = jdbc;
        this.clock = clock;
        this.grace = grace;
    }

    @Transactional
    public void processPatient(UUID patient) {
        jdbc.query(
                "select id from users where id = ? for key share",
                (row, number) -> row.getObject(1, UUID.class),
                patient);
        jdbc.queryForObject(
                "select pg_advisory_xact_lock(hashtextextended(?, 0))",
                Object.class,
                "dose-plan:" + patient);
        var due =
                jdbc.query(
                        "select o.* from dose_occurrences o join prescriptions p on p.id=o.prescription_id"
                                + " where o.patient_id = ? and o.status = 'pending' and p.reminders_enabled"
                                + " and o.scheduled_at <= ? order by o.scheduled_at for update of o",
                        DoseOccurrences::map,
                        patient,
                        now());
        for (var dose : due) {
            if (!dose.scheduledAt().plus(grace).isBefore(now())) {
                notify(dose.id(), patient, "reminder", null);
                continue;
            }
            UUID record = UUID.randomUUID();
            jdbc.update(
                    "insert into dose_records(id, patient_id, medication_id, schedule_id,"
                            + " scheduled_at, status) values (?, ?, ?, ?, ?, 'missed')",
                    record,
                    patient,
                    dose.medicationId(),
                    dose.scheduleId(),
                    dose.scheduledAt());
            jdbc.update(
                    "update dose_occurrences set status = 'missed', dose_record_id = ? where id ="
                            + " ?",
                    record,
                    dose.id());
            notify(dose.id(), patient, "missed_dose", record);
            // Consent and alert opt-in are checked at creation, not copied from an old schedule
            // snapshot.
            var caregivers =
                    jdbc.query(
                            """
                            select distinct r.caregiver_user_id from caregiver_relations r join users u on u.id = r.caregiver_user_id
                            where r.patient_user_id = ? and r.status = 'accepted' and r.can_receive_alerts and u.is_active and u.email_verified
                            """,
                            (row, number) -> row.getObject(1, UUID.class),
                            patient);
            for (UUID caregiver : caregivers)
                notify(dose.id(), caregiver, "caregiver_alert", record);
        }
    }

    private void notify(UUID occurrence, UUID user, String kind, UUID record) {
        if (Boolean.TRUE.equals(
                jdbc.queryForObject(
                        "select exists(select 1 from dose_notification_events where occurrence_id ="
                                + " ? and user_id = ? and kind = ?)",
                        Boolean.class,
                        occurrence,
                        user,
                        kind))) return;
        UUID id = UUID.randomUUID();
        String message =
                "reminder".equals(kind)
                        ? "A scheduled medication reminder is ready. Open Dawak for"
                                + " details."
                        : "A scheduled dose has not been confirmed. Open Dawak for"
                                + " details.";
        jdbc.update(
                "insert into notifications(id, user_id, dose_record_id, type, title, body, message,"
                        + " created_at) values (?, ?, ?, ?, 'Dawak', ?, ?, ?)",
                id,
                user,
                record,
                kind,
                message,
                message,
                now());
        jdbc.update(
                "insert into dose_notification_events(occurrence_id, user_id, kind,"
                        + " notification_id) values (?, ?, ?, ?)",
                occurrence,
                user,
                kind,
                id);
    }

    private OffsetDateTime now() {
        return clock.instant().atOffset(ZoneOffset.UTC);
    }
}
