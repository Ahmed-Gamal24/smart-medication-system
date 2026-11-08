package dev.smart.medication.app.doses;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.*;
import java.util.List;
import java.util.UUID;

/** Materializes one occurrence per schedule/local date; completed history is immutable. */
@Service
public class DosePlanner {
    private final JdbcTemplate jdbc;
    private final Clock clock;

    public DosePlanner(JdbcTemplate jdbc, Clock clock) {
        this.jdbc = jdbc;
        this.clock = clock;
    }

    record Schedule(
            UUID id,
            UUID medication,
            UUID prescription,
            LocalTime time,
            String frequency,
            LocalDate start,
            LocalDate end,
            Integer days,
            String drug,
            String dosage,
            String instructions,
            OffsetDateTime created) {}

    public ZoneId timezone(UUID patient) {
        var zones =
                jdbc.query(
                        "select timezone from patient_profiles where user_id = ?",
                        (row, number) -> row.getString(1),
                        patient);
        return ZoneId.of(zones.isEmpty() ? "Africa/Cairo" : zones.getFirst());
    }

    /** Gaps shift forward by the gap; overlaps select the earlier offset, creating one dose. */
    public static OffsetDateTime resolve(LocalDate date, LocalTime time, ZoneId zone) {
        return date.atTime(time).atZone(zone).toOffsetDateTime();
    }

    @Transactional
    public void plan(UUID patient, LocalDate from, LocalDate to) {
        jdbc.query(
                "select id from users where id = ? for key share",
                (row, number) -> row.getObject(1, UUID.class),
                patient);
        if (to.isBefore(from)
                || Duration.between(from.atStartOfDay(), to.atStartOfDay()).toDays() > 31)
            throw new IllegalArgumentException("Dose planning is limited to 32 dates");
        jdbc.queryForObject(
                "select pg_advisory_xact_lock(hashtextextended(?, 0))",
                Object.class,
                "dose-plan:" + patient);
        ZoneId zone = timezone(patient);
        var cutovers =
                jdbc.query(
                        "select timezone_changed_at from patient_profiles where user_id=?",
                        (row, n) -> row.getObject(1, OffsetDateTime.class),
                        patient);
        OffsetDateTime cutover = cutovers.isEmpty() ? null : cutovers.getFirst();
        var schedules =
                jdbc.query(
                        """
                        select s.*, m.prescription_id, m.drug_name, m.dosage, m.instructions, m.total_days, p.start_date, p.end_date,
                          greatest(s.planning_starts_at,p.reminders_enabled_at) as reminder_cutover
                        from medication_schedules s join medications m on m.id = s.medication_id
                        join prescriptions p on p.id = m.prescription_id join users u on u.id = p.patient_id
                        where p.patient_id = ? and u.is_active and u.email_verified and s.is_active and m.is_active
                          and p.status = 'active' and p.reminders_enabled and s.frequency <> 'as_needed'
                        """,
                        (row, number) ->
                                new Schedule(
                                        row.getObject("id", UUID.class),
                                        row.getObject("medication_id", UUID.class),
                                        row.getObject("prescription_id", UUID.class),
                                        row.getObject("scheduled_time", LocalTime.class),
                                        row.getString("frequency"),
                                        row.getObject("start_date", LocalDate.class),
                                        row.getObject("end_date", LocalDate.class),
                                        (Integer) row.getObject("total_days"),
                                        row.getString("drug_name"),
                                        row.getString("dosage"),
                                        row.getString("instructions"),
                                        row.getObject("reminder_cutover", OffsetDateTime.class)),
                        patient);
        // Cancel only future unconfirmed work when treatment is stopped; preserve historical
        // outcomes.
        jdbc.update(
                """
                update dose_occurrences o set status = 'cancelled' where o.patient_id = ? and o.status = 'pending'
                  and o.scheduled_at > ? and not exists (
                    select 1 from medication_schedules s join medications m on m.id = s.medication_id
                    join prescriptions p on p.id = m.prescription_id join users u on u.id = p.patient_id
                    where s.id = o.schedule_id and s.is_active and m.is_active and p.status = 'active' and p.reminders_enabled
                      and u.is_active and u.email_verified and s.frequency <> 'as_needed'
                      and o.local_date >= p.start_date and (p.end_date is null or o.local_date <= p.end_date)
                      and (m.total_days is null or o.local_date < p.start_date + m.total_days)
                      and (s.frequency = 'daily' or exists(select 1 from schedule_days d where d.schedule_id = s.id and d.day_of_week = extract(isodow from o.local_date)))
                  )
                """,
                patient,
                now());
        for (var schedule : schedules) {
            List<Integer> days =
                    jdbc.query(
                            "select day_of_week from schedule_days where schedule_id = ?",
                            (row, n) -> row.getInt(1),
                            schedule.id());
            for (LocalDate date = from; !date.isAfter(to); date = date.plusDays(1)) {
                if (date.isBefore(schedule.start())
                        || schedule.end() != null && date.isAfter(schedule.end())
                        || schedule.days() != null
                                && !date.isBefore(schedule.start().plusDays(schedule.days()))
                        || "specific_days".equals(schedule.frequency())
                                && !days.contains(date.getDayOfWeek().getValue())) continue;
                OffsetDateTime due = resolve(date, schedule.time(), zone);
                // Adoption never invents missed doses for dates before the scheduling engine
                // existed.
                if (due.toInstant().isBefore(schedule.created().toInstant())
                        || cutover != null && due.toInstant().isBefore(cutover.toInstant())) {
                    // A travel/timezone edit must never backdate a future plan into a fabricated
                    // missed dose.
                    jdbc.update(
                            "update dose_occurrences set status='cancelled' where schedule_id=? and"
                                + " local_date=? and status in('pending','cancelled') and"
                                + " scheduled_at>? and dose_record_id is null",
                            schedule.id(),
                            date,
                            now());
                    continue;
                }
                jdbc.update(
                        """
                        insert into dose_occurrences(id, patient_id, prescription_id, medication_id, schedule_id,
                            local_date, scheduled_at, timezone, drug_name, dosage, instructions)
                        values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                        on conflict (schedule_id, local_date) do update set scheduled_at = excluded.scheduled_at,
                            timezone = excluded.timezone, drug_name = excluded.drug_name, dosage = excluded.dosage,
                            instructions = excluded.instructions, status = 'pending'
                        where dose_occurrences.status in ('pending', 'cancelled') and dose_occurrences.scheduled_at > ?
                          and dose_occurrences.dose_record_id is null
                        """,
                        UUID.randomUUID(),
                        patient,
                        schedule.prescription(),
                        schedule.medication(),
                        schedule.id(),
                        date,
                        due,
                        zone.getId(),
                        schedule.drug(),
                        schedule.dosage(),
                        schedule.instructions(),
                        now());
            }
        }
    }

    private OffsetDateTime now() {
        return clock.instant().atOffset(ZoneOffset.UTC);
    }
}
