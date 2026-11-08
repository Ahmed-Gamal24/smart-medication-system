package dev.smart.medication.app.records;

import dev.smart.medication.app.auth.security.*;
import dev.smart.medication.app.auth.session.SessionService;
import dev.smart.medication.app.common.AuditService;
import dev.smart.medication.app.doses.DosePlanner;
import dev.smart.medication.app.treatments.TreatmentCommands;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.time.*;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.json.JsonMapper;

@Service
public class PatientRecordCommands {
    public record Plan(@NotNull UUID eventId, @NotNull LocalDate startDate, LocalDate endDate,
        @Size(max = 255) String reportedPrescriber,
        @NotNull @Valid TreatmentCommands.Drug medication) {
        @Override
        public String toString() {
            return "PersonalPlan[REDACTED]";
        }
    }
    public record Created(UUID prescriptionId) {}
    public record VisitRequest(@NotNull UUID eventId, @NotNull LocalDate visitedOn,
        @NotBlank @Size(max = 255) String reportedDoctor, @Size(max = 255) String place,
        @Size(max = 4000) String notes, UUID prescriptionId) {
        @Override
        public String toString() {
            return "Visit[REDACTED]";
        }
    }
    public record Visit(UUID id, UUID patientId, LocalDate visitedOn, String reportedDoctor,
        String place, String notes, UUID prescriptionId, OffsetDateTime createdAt) {}
    private final JdbcTemplate jdbc;
    private final CurrentUser current;
    private final AccessPolicy access;
    private final JsonMapper json;
    private final DosePlanner planner;
    private final AuditService audit;
    private final Clock clock;
    public PatientRecordCommands(JdbcTemplate jdbc, CurrentUser current, AccessPolicy access,
        JsonMapper json, DosePlanner planner, AuditService audit, Clock clock) {
        this.jdbc = jdbc;
        this.current = current;
        this.access = access;
        this.json = json;
        this.planner = planner;
        this.audit = audit;
        this.clock = clock;
    }
    private UUID lockPatient() {
        access.requirePatientWrite(current.id());
        jdbc.queryForObject("select id from users where id=? for update", UUID.class, current.id());
        jdbc.queryForObject("select pg_advisory_xact_lock(hashtextextended(?,0))", Object.class,
            "dose-plan:" + current.id());
        return current.id();
    }
    @Transactional
    public Created save(Plan request, UUID replaces) {
        UUID patient = lockPatient();
        String hash = SessionService.hash(json.writeValueAsString(request) + ":" + replaces);
        var prior = jdbc.queryForList(
            "select * from patient_plan_commands where event_id=?", request.eventId());
        if (!prior.isEmpty()) {
            CurrentUser.require(patient.equals(prior.getFirst().get("patient_id")));
            if (!hash.equals(prior.getFirst().get("request_hash")))
                throw conflict();
            return new Created((UUID) prior.getFirst().get("prescription_id"));
        }
        if (replaces != null)
            ownedPersonal(replaces, patient);
        LocalDate today = LocalDate.now(clock.withZone(planner.timezone(patient)));
        if (request.startDate().isBefore(today) || request.startDate().isAfter(today.plusYears(10))
            || request.endDate() != null
                && (request.endDate().isBefore(request.startDate())
                    || request.endDate().isAfter(request.startDate().plusYears(10))))
            throw invalid("Choose current or future treatment dates within ten years");
        var drug = request.medication();
        Set<LocalTime> times = new HashSet<>();
        for (var slot : drug.schedules()) {
            if (!times.add(slot.time()) || new HashSet<>(slot.days()).size() != slot.days().size()
                || ("specific_days".equals(slot.frequency()) == slot.days().isEmpty()))
                throw invalid("Use distinct times and valid schedule weekdays");
        }
        if (replaces != null) {
            jdbc.update("update prescriptions set status='completed' where id=?", replaces);
        }
        UUID id = UUID.randomUUID(), medication = UUID.randomUUID();
        jdbc.update(
            "insert into prescriptions(id,patient_id,doctor_id,source,reported_prescriber,start_date,end_date,status,replaces_id,reminders_enabled) values(?,?,null,'personal',?,?,?,'active',?,true)",
            id, patient, trim(request.reportedPrescriber()), request.startDate(), request.endDate(),
            replaces);
        jdbc.update(
            "insert into medications(id,prescription_id,drug_name,dosage,instructions,total_days,is_active,created_at,updated_at) values(?,?,?,?,?,?,true,now(),now())",
            medication, id, drug.drugName().trim(), drug.dosage().trim(), trim(drug.instructions()),
            drug.totalDays());
        for (var slot : drug.schedules()) {
            UUID schedule = UUID.randomUUID();
            jdbc.update(
                "insert into medication_schedules(id,medication_id,scheduled_time,frequency,is_active,created_at,updated_at) values(?,?,?,?,true,now(),now())",
                schedule, medication, java.sql.Time.valueOf(slot.time()), slot.frequency());
            for (Integer day : slot.days())
                jdbc.update("insert into schedule_days(id,schedule_id,day_of_week) values(?,?,?)",
                    UUID.randomUUID(), schedule, day);
        }
        jdbc.update(
            "insert into patient_plan_commands(event_id,patient_id,request_hash,prescription_id) values(?,?,?,?)",
            request.eventId(), patient, hash, id);
        planner.plan(patient, today, today.plusDays(7));
        audit.record("PERSONAL_PLAN_SAVED", patient, patient,
            Map.of("prescriptionId", id, "eventId", request.eventId()));
        return new Created(id);
    }
    private void ownedPersonal(UUID id, UUID patient) {
        var row = jdbc.queryForList(
            "select patient_id,source,status from prescriptions where id=? for update", id);
        if (row.isEmpty())
            throw AccessPolicy.notFound();
        CurrentUser.require(patient.equals(row.getFirst().get("patient_id"))
            && "personal".equals(row.getFirst().get("source")));
        if (!"active".equals(row.getFirst().get("status")))
            throw conflict();
    }
    @Transactional
    public void archive(UUID id) {
        UUID patient = lockPatient();
        // Repeating an archive after an unknown outcome is safe.
        var row = jdbc.queryForList("select patient_id,source from prescriptions where id=?", id);
        if (row.isEmpty())
            throw AccessPolicy.notFound();
        CurrentUser.require(patient.equals(row.getFirst().get("patient_id"))
            && "personal".equals(row.getFirst().get("source")));
        jdbc.update("update prescriptions set status='completed' where id=?", id);
        LocalDate today = LocalDate.now(clock.withZone(planner.timezone(patient)));
        planner.plan(patient, today, today.plusDays(7));
        audit.record("PERSONAL_PLAN_ARCHIVED", patient, patient, Map.of("prescriptionId", id));
    }
    @Transactional
    public Visit addVisit(VisitRequest request) {
        UUID patient = lockPatient();
        String hash = SessionService.hash(json.writeValueAsString(request));
        var prior = jdbc.queryForList(
            "select id,patient_id,request_hash from patient_visits where event_id=?",
            request.eventId());
        if (!prior.isEmpty()) {
            CurrentUser.require(patient.equals(prior.getFirst().get("patient_id")));
            if (!hash.equals(prior.getFirst().get("request_hash")))
                throw conflict();
            return visit((UUID) prior.getFirst().get("id"));
        }
        if (request.visitedOn().isAfter(LocalDate.now(clock.withZone(planner.timezone(patient)))))
            throw invalid("A visit must have already happened");
        if (request.prescriptionId() != null)
            AccessPolicy.sameOwner(
                patient, access.prescription(request.prescriptionId()).getPatientId());
        UUID id = UUID.randomUUID();
        jdbc.update(
            "insert into patient_visits(id,patient_id,event_id,request_hash,visited_on,reported_doctor,place,notes,prescription_id) values(?,?,?,?,?,?,?,?,?)",
            id, patient, request.eventId(), hash, request.visitedOn(),
            request.reportedDoctor().trim(), trim(request.place()), trim(request.notes()),
            request.prescriptionId());
        audit.record("PATIENT_VISIT_RECORDED", patient, patient, Map.of("visitId", id));
        return visit(id);
    }
    public Visit visit(UUID id) {
        var rows = jdbc.query(
            "select * from patient_visits where id=?", PatientRecordCommands::mapVisit, id);
        if (rows.isEmpty())
            throw AccessPolicy.notFound();
        access.requirePatientRead(rows.getFirst().patientId());
        return rows.getFirst();
    }
    public List<Visit> visits(UUID patient) {
        access.requirePatientRead(patient);
        var page = dev.smart.medication.app.common.ListWindow.request();
        return jdbc.query(
            "select * from patient_visits where patient_id=? order by visited_on desc,id limit ? offset ?",
            PatientRecordCommands::mapVisit, patient, page.getPageSize(), page.getOffset());
    }
    private static Visit mapVisit(java.sql.ResultSet row, int n) throws java.sql.SQLException {
        return new Visit(row.getObject("id", UUID.class), row.getObject("patient_id", UUID.class),
            row.getObject("visited_on", LocalDate.class), row.getString("reported_doctor"),
            row.getString("place"), row.getString("notes"),
            row.getObject("prescription_id", UUID.class),
            row.getObject("created_at", OffsetDateTime.class));
    }
    private static String trim(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }
    private static ResponseStatusException invalid(String message) {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST, message);
    }
    private static ResponseStatusException conflict() {
        return new ResponseStatusException(HttpStatus.CONFLICT,
            "This record has changed or this command was already used with different content");
    }
}
