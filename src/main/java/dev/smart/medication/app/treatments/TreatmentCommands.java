package dev.smart.medication.app.treatments;

import dev.smart.medication.app.auth.security.CurrentUser;
import dev.smart.medication.app.auth.session.SessionService;
import dev.smart.medication.app.common.AuditService;
import dev.smart.medication.app.medications.entity.*;
import dev.smart.medication.app.medications.service.*;
import dev.smart.medication.app.prescriptions.entity.Prescription;
import dev.smart.medication.app.prescriptions.service.PrescriptionService;
import dev.smart.medication.app.user.repository.UserRepository;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import tools.jackson.databind.json.JsonMapper;

import java.sql.Time;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.*;

/** A complete prescription is created atomically and is safe to retry after a network failure. */
@Service
public class TreatmentCommands {
    public record Schedule(
            @NotNull LocalTime time,
            @NotBlank @Pattern(regexp = "daily|specific_days|as_needed") String frequency,
            @NotNull @Size(max = 7) List<@Min(1) @Max(7) Integer> days) {}

    public record Drug(
            @NotBlank @Size(max = 255) String drugName,
            @NotBlank @Size(max = 255) String dosage,
            @Size(max = 4000) String instructions,
            @Min(1) @Max(3650) Integer totalDays,
            @NotEmpty @Size(max = 6) List<@Valid Schedule> schedules) {}

    public record Create(
            @NotNull UUID eventId,
            @NotNull UUID patientId,
            @Size(max = 255) String diagnosis,
            @NotNull LocalDate startDate,
            LocalDate endDate,
            @NotEmpty @Size(max = 10) List<@Valid Drug> medications) {
        @Override
        public String toString() {
            return "CreateTreatment[REDACTED]";
        }
    }

    public record Created(UUID prescriptionId, List<UUID> medicationIds, List<UUID> scheduleIds) {}

    private final CurrentUser current;
    private final UserRepository users;
    private final JdbcTemplate jdbc;
    private final JsonMapper json;
    private final PrescriptionService prescriptions;
    private final MedicationService medications;
    private final MedicationScheduleService schedules;
    private final ScheduleDayService days;
    private final AuditService audit;

    public TreatmentCommands(
            CurrentUser current,
            UserRepository users,
            JdbcTemplate jdbc,
            JsonMapper json,
            PrescriptionService prescriptions,
            MedicationService medications,
            MedicationScheduleService schedules,
            ScheduleDayService days,
            AuditService audit) {
        this.current = current;
        this.users = users;
        this.jdbc = jdbc;
        this.json = json;
        this.prescriptions = prescriptions;
        this.medications = medications;
        this.schedules = schedules;
        this.days = days;
        this.audit = audit;
    }

    @Transactional
    public Created create(Create request) {
        current.requireRole("doctor");
        current.requireVerifiedEmail();
        var doctor =
                users.findLockedById(current.id())
                        .filter(u -> u.isActive() && "doctor".equals(u.getRole()))
                        .orElseThrow(
                                () ->
                                        new org.springframework.security.access
                                                .AccessDeniedException("Approval required"));
        String hash = SessionService.hash(json.writeValueAsString(request));
        var replay =
                jdbc.query(
                        "select * from treatment_commands where event_id = ?",
                        (row, n) -> {
                            current.requireSelf(row.getObject("doctor_id", UUID.class));
                            if (!hash.equals(row.getString("request_hash")))
                                throw new ResponseStatusException(
                                        HttpStatus.CONFLICT,
                                        "This treatment event ID was used with different content");
                            return json.readValue(row.getString("response"), Created.class);
                        },
                        request.eventId());
        if (!replay.isEmpty()) return replay.getFirst();
        if (request.endDate() != null && request.endDate().isBefore(request.startDate()))
            throw invalid("End date must not precede start date");
        for (Drug drug : request.medications()) {
            Set<LocalTime> times = new HashSet<>();
            for (Schedule schedule : drug.schedules()) {
                if (!times.add(schedule.time()))
                    throw invalid("Use one schedule per medication time");
                if (new HashSet<>(schedule.days()).size() != schedule.days().size())
                    throw invalid("Schedule weekdays must be distinct");
                if ("specific_days".equals(schedule.frequency()) == schedule.days().isEmpty())
                    throw invalid("Only specific-day schedules require weekdays");
            }
        }
        Prescription prescription = new Prescription();
        prescription.setDoctorId(doctor.getId());
        prescription.setPatientId(request.patientId());
        prescription.setDiagnosis(request.diagnosis());
        prescription.setStartDate(request.startDate());
        prescription.setEndDate(request.endDate());
        prescription.setStatus("active");
        prescription = prescriptions.createPrescription(prescription);
        List<UUID> medicationIds = new ArrayList<>(), scheduleIds = new ArrayList<>();
        for (Drug drug : request.medications()) {
            Medication medication = new Medication();
            medication.setPrescriptionId(prescription.getId());
            medication.setDrugName(drug.drugName());
            medication.setDosage(drug.dosage());
            medication.setInstructions(drug.instructions());
            medication.setTotalDays(drug.totalDays());
            medication.setRefillReminderDays(3);
            medication.setActive(true);
            medication = medications.createMedication(medication);
            medicationIds.add(medication.getId());
            for (Schedule slot : drug.schedules()) {
                MedicationSchedule schedule = new MedicationSchedule();
                schedule.setMedicationId(medication.getId());
                schedule.setScheduledTime(Time.valueOf(slot.time()));
                schedule.setFrequency(slot.frequency());
                schedule.setActive(true);
                schedule = schedules.createMedicationSchedule(schedule);
                scheduleIds.add(schedule.getId());
                for (Integer day : slot.days()) {
                    ScheduleDay entry = new ScheduleDay();
                    entry.setScheduleId(schedule.getId());
                    entry.setDayOfWeek(day);
                    days.createScheduleDay(entry);
                }
            }
        }
        Created response = new Created(prescription.getId(), medicationIds, scheduleIds);
        jdbc.update(
                "insert into treatment_commands(event_id,doctor_id,request_hash,response)"
                        + " values(?,?,?,?::jsonb)",
                request.eventId(),
                doctor.getId(),
                hash,
                json.writeValueAsString(response));
        audit.record(
                "TREATMENT_CREATED",
                doctor.getId(),
                request.patientId(),
                Map.of("prescriptionId", prescription.getId(), "eventId", request.eventId()));
        return response;
    }

    private ResponseStatusException invalid(String message) {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST, message);
    }
}
