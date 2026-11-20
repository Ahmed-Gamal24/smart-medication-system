package dev.smart.medication.app.doses;

import dev.smart.medication.app.auth.security.AccessPolicy;
import dev.smart.medication.app.auth.security.CurrentUser;
import dev.smart.medication.app.auth.session.SessionService;
import dev.smart.medication.app.common.AuditService;

import jakarta.validation.constraints.*;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import tools.jackson.databind.json.JsonMapper;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.*;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
public class DoseOccurrences {
    public record Occurrence(
            UUID id,
            UUID patientId,
            UUID prescriptionId,
            UUID medicationId,
            UUID scheduleId,
            LocalDate localDate,
            OffsetDateTime scheduledAt,
            String timezone,
            String drugName,
            String dosage,
            String instructions,
            String status,
            OffsetDateTime takenAt,
            UUID doseRecordId) {}

    public record Confirm(
            @NotNull UUID eventId,
            @NotBlank @Pattern(regexp = "taken|skipped") String status,
            OffsetDateTime takenAt,
            @Size(max = 1000) String notes) {
        @Override
        public String toString() {
            return "Confirm[REDACTED]";
        }
    }

    /** Native recurrence does not need to download a rolling list of occurrence IDs. */
    public record AlarmConfirm(
            @NotNull UUID scheduleId,
            @NotNull LocalDate localDate,
            @NotNull OffsetDateTime scheduledAt,
            @NotNull UUID eventId,
            @NotNull OffsetDateTime takenAt) {
        @Override public String toString() { return "AlarmConfirm[REDACTED]"; }
    }

    private final JdbcTemplate jdbc;
    private final AccessPolicy access;
    private final CurrentUser current;
    private final DosePlanner planner;
    private final JsonMapper json;
    private final AuditService audit;
    private final Clock clock;
    private final Duration grace;

    public DoseOccurrences(
            JdbcTemplate jdbc,
            AccessPolicy access,
            CurrentUser current,
            DosePlanner planner,
            JsonMapper json,
            AuditService audit,
            Clock clock,
            @Value("${app.doses.late-after:60m}") Duration grace) {
        this.jdbc = jdbc;
        this.access = access;
        this.current = current;
        this.planner = planner;
        this.json = json;
        this.audit = audit;
        this.clock = clock;
        this.grace = grace;
        if (grace.isNegative() || grace.isZero())
            throw new IllegalArgumentException("Invalid dose grace period");
    }

    @Transactional
    public List<Occurrence> list(UUID patient, LocalDate from, LocalDate to) {
        access.requirePatientRead(patient);
        LocalDate today = LocalDate.now(clock.withZone(planner.timezone(patient)));
        if (to.isBefore(from)
                || from.isBefore(today.minusDays(31))
                || to.isAfter(today.plusDays(7))
                || from.plusDays(7).isBefore(to))
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Choose at most eight dates within the past month and next week");
        planner.plan(patient, from, to);
        return jdbc.query(
                "select * from dose_occurrences where patient_id = ? and local_date between ? and ?"
                        + " order by scheduled_at, id limit 500",
                DoseOccurrences::map,
                patient,
                from,
                to);
    }

    @Transactional
    public Occurrence confirm(UUID id, Confirm request) {
        current.requireRole("patient");
        current.requireVerifiedEmail();
        jdbc.query(
                "select id from users where id=? for key share",
                (row, n) -> row.getObject(1, UUID.class),
                current.id());
        return record(id, request, current.id(), "app", current.id(), null, "");
    }

    @Transactional
    public Occurrence confirmAlarm(AlarmConfirm request) {
        current.requireRole("patient");
        current.requireVerifiedEmail();
        UUID patient = current.id();
        LocalDate today = LocalDate.now(clock.withZone(planner.timezone(patient)));
        if (request.localDate().isBefore(today.minusDays(8)) || request.localDate().isAfter(today.plusDays(1)))
            throw conflict("Offline confirmations must be synchronized within seven days");
        // Match the canonical lock order before materializing a date or deduplicating an event.
        jdbc.query("select id from users where id=? for key share", (row, n) -> row.getObject(1, UUID.class), patient);
        boolean owned = Boolean.TRUE.equals(jdbc.queryForObject("""
                select exists(select 1 from medication_schedules s join medications m on m.id=s.medication_id
                join prescriptions p on p.id=m.prescription_id where s.id=? and p.patient_id=?)
                """, Boolean.class, request.scheduleId(), patient));
        CurrentUser.require(owned);
        planner.plan(patient, request.localDate(), request.localDate());
        var matches = jdbc.query("select * from dose_occurrences where patient_id=? and schedule_id=? and local_date=?",
                DoseOccurrences::map, patient, request.scheduleId(), request.localDate());
        if (matches.isEmpty()) throw conflict("This alarm no longer matches an eligible dose");
        Occurrence dose = matches.getFirst();
        if (!dose.scheduledAt().toInstant().equals(request.scheduledAt().toInstant()))
            throw conflict("This alarm time changed. Review your current treatment");
        return record(dose.id(), new Confirm(request.eventId(), "taken", request.takenAt(), null),
                patient, "app", patient, null, "");
    }

    @Transactional
    public Occurrence confirmHardware(UUID id, Confirm request, UUID compartment) {
        var authentication =
                org.springframework.security.core.context.SecurityContextHolder.getContext()
                        .getAuthentication();
        if (authentication == null
                || !(authentication.getPrincipal()
                        instanceof dev.smart.medication.app.hardware.DevicePrincipal device)
                || device.patientId() == null
                || device.boxId() == null)
            throw new org.springframework.security.authentication.BadCredentialsException(
                    "Paired hardware authentication required");
        CurrentUser.require("taken".equals(request.status()));
        var owners =
                jdbc.query(
                        "select id from users where id=? and is_active and email_verified for key"
                            + " share",
                        (row, n) -> row.getObject(1, UUID.class),
                        device.patientId());
        if (owners.isEmpty())
            throw new org.springframework.security.authentication.BadCredentialsException(
                    "Paired account unavailable");
        var bindings =
                jdbc.query(
                        "select paired_box_id from hardware_assets where id=? and is_active and"
                            + " token_version=? for update",
                        (row, n) -> row.getObject(1, UUID.class),
                        device.assetId(),
                        device.tokenVersion());
        if (bindings.isEmpty() || !device.boxId().equals(bindings.getFirst()))
            throw conflict("Device pairing changed");
        boolean owned =
                Boolean.TRUE.equals(
                        jdbc.queryForObject(
                                "select exists(select 1 from box_compartments where id=? and"
                                    + " box_id=?)",
                                Boolean.class,
                                compartment,
                                device.boxId()));
        CurrentUser.require(owned);
        return record(
                id,
                request,
                device.patientId(),
                "hardware",
                null,
                compartment,
                "hardware:" + device.assetId() + ":" + compartment + ":");
    }

    private Occurrence record(
            UUID id,
            Confirm request,
            UUID patient,
            String source,
            UUID actor,
            UUID compartment,
            String origin) {
        // One lock order for planning, event deduplication and confirmation across all instances.
        jdbc.queryForObject(
                "select pg_advisory_xact_lock(hashtextextended(?, 0))",
                Object.class,
                "dose-plan:" + patient);
        String fingerprint =
                SessionService.hash(id + ":" + origin + json.writeValueAsString(request));
        var existing =
                jdbc.query(
                        "select * from dose_confirmations where event_id = ?",
                        (row, n) -> {
                            CurrentUser.require(
                                    patient.equals(row.getObject("patient_id", UUID.class)));
                            if (!fingerprint.equals(row.getString("request_hash")))
                                throw conflict("This event ID was used with different content");
                            return json.readValue(row.getString("response"), Occurrence.class);
                        },
                        request.eventId());
        if (!existing.isEmpty()) return existing.getFirst();
        Occurrence value = get(id);
        CurrentUser.require(patient.equals(value.patientId()));
        if (compartment != null) {
            boolean assigned =
                    Boolean.TRUE.equals(
                            jdbc.queryForObject(
                                    "select exists(select 1 from box_compartments where id=? and"
                                        + " medication_id=?)",
                                    Boolean.class,
                                    compartment,
                                    value.medicationId()));
            CurrentUser.require(assigned);
        }
        LocalDate today = LocalDate.now(clock.withZone(planner.timezone(value.patientId())));
        planner.plan(value.patientId(), today.minusDays(7), today.plusDays(7));
        value = get(id);
        if (!List.of("pending", "missed").contains(value.status()))
            throw conflict("This occurrence is already completed or cancelled");
        OffsetDateTime now = clock.instant().atOffset(ZoneOffset.UTC);
        if (value.scheduledAt().isAfter(now.plusMinutes(60)))
            throw conflict("This dose is not due yet");
        if (value.scheduledAt().isBefore(now.minusDays(7)))
            throw conflict("Offline confirmations must be synchronized within seven days");
        OffsetDateTime taken =
                "taken".equals(request.status())
                        ? (request.takenAt() == null ? now : request.takenAt())
                        : null;
        if ("skipped".equals(request.status()) && request.takenAt() != null)
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "Skipped doses cannot have a taken time");
        if (taken != null
                && (taken.isAfter(now.plusMinutes(5))
                        || taken.isBefore(value.scheduledAt().minusHours(1))))
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Taken time must be near or after this dose and cannot be in the future");
        String status =
                taken == null
                        ? "skipped"
                        : taken.isAfter(value.scheduledAt().plus(grace)) ? "late" : "taken";
        UUID record = value.doseRecordId() == null ? UUID.randomUUID() : value.doseRecordId();
        jdbc.update(
                """
                insert into dose_records(id, patient_id, medication_id, schedule_id, compartment_id, scheduled_at, taken_at, status, confirmed_by, notes)
                values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                on conflict (id) do update set taken_at = excluded.taken_at, status = excluded.status,
                    confirmed_by = excluded.confirmed_by, compartment_id = excluded.compartment_id, notes = excluded.notes
                """,
                record,
                value.patientId(),
                value.medicationId(),
                value.scheduleId(),
                compartment,
                value.scheduledAt(),
                taken,
                status,
                source,
                request.notes());
        jdbc.update(
                "update dose_occurrences set status = ?, taken_at = ?, dose_record_id = ? where id"
                        + " = ?",
                status,
                taken,
                record,
                id);
        Occurrence response = get(id);
        jdbc.update(
                "insert into dose_confirmations(event_id, patient_id, occurrence_id, request_hash,"
                        + " response) values (?, ?, ?, ?, ?::jsonb)",
                request.eventId(),
                value.patientId(),
                id,
                fingerprint,
                json.writeValueAsString(response));
        audit.record(
                "DOSE_CONFIRMED",
                actor,
                value.patientId(),
                Map.of(
                        "occurrenceId",
                        id,
                        "eventId",
                        request.eventId(),
                        "status",
                        status,
                        "source",
                        source));
        return response;
    }

    private Occurrence get(UUID id) {
        return jdbc
                .query("select * from dose_occurrences where id = ?", DoseOccurrences::map, id)
                .stream()
                .findFirst()
                .orElseThrow(AccessPolicy::notFound);
    }

    static Occurrence map(ResultSet row, int number) throws SQLException {
        return new Occurrence(
                row.getObject("id", UUID.class),
                row.getObject("patient_id", UUID.class),
                row.getObject("prescription_id", UUID.class),
                row.getObject("medication_id", UUID.class),
                row.getObject("schedule_id", UUID.class),
                row.getObject("local_date", LocalDate.class),
                row.getObject("scheduled_at", OffsetDateTime.class),
                row.getString("timezone"),
                row.getString("drug_name"),
                row.getString("dosage"),
                row.getString("instructions"),
                row.getString("status"),
                row.getObject("taken_at", OffsetDateTime.class),
                row.getObject("dose_record_id", UUID.class));
    }

    private ResponseStatusException conflict(String message) {
        return new ResponseStatusException(HttpStatus.CONFLICT, message);
    }
}
