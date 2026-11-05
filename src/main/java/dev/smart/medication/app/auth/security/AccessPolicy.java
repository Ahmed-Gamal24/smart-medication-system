package dev.smart.medication.app.auth.security;

import dev.smart.medication.app.caregivers.repository.CaregiverRelationRepository;
import dev.smart.medication.app.clinical.DoctorPatientRelations;
import dev.smart.medication.app.doserecords.entity.DoseRecord;
import dev.smart.medication.app.medications.entity.Medication;
import dev.smart.medication.app.medications.entity.MedicationSchedule;
import dev.smart.medication.app.medications.repository.MedicationRepository;
import dev.smart.medication.app.medications.repository.MedicationScheduleRepository;
import dev.smart.medication.app.prescriptions.entity.Prescription;
import dev.smart.medication.app.prescriptions.repository.PrescriptionRepository;
import dev.smart.medication.app.reports.entity.AdherenceReport;
import dev.smart.medication.app.smartbox.entity.BoxCompartment;
import dev.smart.medication.app.smartbox.entity.SmartBox;
import dev.smart.medication.app.smartbox.repository.BoxCompartmentRepository;
import dev.smart.medication.app.smartbox.repository.SmartBoxRepository;
import dev.smart.medication.app.user.repository.UserRepository;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Objects;
import java.util.UUID;

/** Authorization follows database ownership, never a client-provided role or owner ID. */
@Component
public class AccessPolicy {
    private final org.springframework.jdbc.core.JdbcTemplate jdbc;
    private final CurrentUser current;
    private final DoctorPatientRelations clinicalRelations;
    private final UserRepository users;
    private final CaregiverRelationRepository relations;
    private final PrescriptionRepository prescriptions;
    private final MedicationRepository medications;
    private final MedicationScheduleRepository schedules;
    private final SmartBoxRepository boxes;
    private final BoxCompartmentRepository compartments;

    public AccessPolicy(
            CurrentUser current,
            org.springframework.jdbc.core.JdbcTemplate jdbc,
            UserRepository users,
            CaregiverRelationRepository relations,
            PrescriptionRepository prescriptions,
            MedicationRepository medications,
            MedicationScheduleRepository schedules,
            SmartBoxRepository boxes,
            BoxCompartmentRepository compartments,
            DoctorPatientRelations clinicalRelations) {
        this.current = current;
        this.jdbc = jdbc;
        this.clinicalRelations = clinicalRelations;
        this.users = users;
        this.relations = relations;
        this.prescriptions = prescriptions;
        this.medications = medications;
        this.schedules = schedules;
        this.boxes = boxes;
        this.compartments = compartments;
    }

    public List<UUID> readablePatientIds() {
        if (current.hasRole("patient")) {
            return List.of(current.id());
        }
        if (!current.get().emailVerified()) return List.of();
        if (current.hasRole("doctor")) {
            return clinicalRelations.patientsForDoctor(current.id());
        }
        if (current.hasRole("caregiver")) {
            return relations.findByCaregiverUserIdAndStatus(current.id(), "accepted").stream()
                    .map(relation -> relation.getPatientUserId())
                    .distinct()
                    .toList();
        }
        return List.of();
    }

    public boolean canReadPatient(UUID patientId) {
        return (current.hasRole("patient") && current.id().equals(patientId))
                || (current.get().emailVerified()
                        && current.hasRole("doctor")
                        && clinicalRelations.accepted(current.id(), patientId))
                || (current.get().emailVerified()
                        && current.hasRole("caregiver")
                        && relations.existsByCaregiverUserIdAndPatientUserIdAndStatus(
                                current.id(), patientId, "accepted"));
    }

    public void requirePatientRead(UUID patientId) {
        CurrentUser.require(canReadPatient(patientId));
    }

    public void requirePatientWrite(UUID patientId) {
        current.requireVerifiedEmail();
        current.requireRole("patient");
        current.requireSelf(patientId);
        recordActor();
    }

    private void recordActor() {
        jdbc.queryForObject("select set_config('app.clinical_actor',?,true)", String.class, current.id().toString());
    }

    public void requireUserRole(UUID userId, String role) {
        requiredId(userId);
        boolean valid =
                users.findById(userId)
                        .filter(user -> user.isActive() && role.equals(user.getRole()))
                        .isPresent();
        if (!valid) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "An active " + role + " account is required");
        }
    }

    public List<UUID> readablePrescriptionIds() {
        return prescriptions.findByPatientIdIn(readablePatientIds()).stream()
                .map(Prescription::getId)
                .toList();
    }

    public List<UUID> readableMedicationIds() {
        return medications.findByPrescriptionIdIn(readablePrescriptionIds()).stream()
                .map(Medication::getId)
                .toList();
    }

    public List<UUID> readableScheduleIds() {
        return schedules.findByMedicationIdIn(readableMedicationIds()).stream()
                .map(MedicationSchedule::getId)
                .toList();
    }

    public List<UUID> readableBoxIds() {
        return boxes.findByPatientIdIn(readablePatientIds()).stream().map(SmartBox::getId).toList();
    }

    public List<UUID> readableCompartmentIds() {
        return compartments.findByBoxIdIn(readableBoxIds()).stream()
                .map(BoxCompartment::getId)
                .toList();
    }

    public Prescription prescription(UUID id) {
        requiredId(id);
        return prescriptions.findById(id).orElseThrow(AccessPolicy::notFound);
    }

    public boolean canReadPrescription(Prescription prescription) {
        return canReadPatient(prescription.getPatientId());
    }

    public void requirePrescriptionRead(UUID id) {
        CurrentUser.require(canReadPrescription(prescription(id)));
    }

    public void requirePrescriptionWrite(UUID id) {
        requirePrescriptionWrite(prescription(id));
    }

    public void requirePrescriptionWrite(Prescription prescription) {
        current.requireVerifiedEmail();
        current.requireRole("doctor");
        current.requireSelf(prescription.getDoctorId());
        CurrentUser.require(clinicalRelations.accepted(current.id(), prescription.getPatientId()));
        recordActor();
    }

    public Medication medication(UUID id) {
        requiredId(id);
        return medications.findById(id).orElseThrow(AccessPolicy::notFound);
    }

    public void requireMedicationRead(UUID id) {
        requirePrescriptionRead(medication(id).getPrescriptionId());
    }

    public void requireMedicationWrite(UUID id) {
        requirePrescriptionWrite(medication(id).getPrescriptionId());
    }

    public UUID medicationPatientId(UUID id) {
        return prescription(medication(id).getPrescriptionId()).getPatientId();
    }

    public MedicationSchedule schedule(UUID id) {
        requiredId(id);
        return schedules.findById(id).orElseThrow(AccessPolicy::notFound);
    }

    public void requireScheduleRead(UUID id) {
        requireMedicationRead(schedule(id).getMedicationId());
    }

    public void requireScheduleWrite(UUID id) {
        requireMedicationWrite(schedule(id).getMedicationId());
    }

    public SmartBox box(UUID id) {
        requiredId(id);
        return boxes.findById(id).orElseThrow(AccessPolicy::notFound);
    }

    public void requireBoxRead(UUID id) {
        requirePatientRead(box(id).getPatientId());
    }

    public void requireBoxWrite(UUID id) {
        requirePatientWrite(box(id).getPatientId());
    }

    public BoxCompartment compartment(UUID id) {
        requiredId(id);
        return compartments.findById(id).orElseThrow(AccessPolicy::notFound);
    }

    public void requireCompartmentRead(UUID id) {
        requireBoxRead(compartment(id).getBoxId());
    }

    public void requireCompartmentWrite(UUID id) {
        requireBoxWrite(compartment(id).getBoxId());
    }

    public void requireDoseRead(DoseRecord dose) {
        requireMedicationRead(dose.getMedicationId());
        sameOwner(medicationPatientId(dose.getMedicationId()), dose.getPatientId());
    }

    public void requireDoseWrite(DoseRecord dose) {
        requirePatientWrite(dose.getPatientId());
        sameOwner(medicationPatientId(dose.getMedicationId()), dose.getPatientId());
        if (dose.getScheduleId() != null) {
            sameOwner(dose.getMedicationId(), schedule(dose.getScheduleId()).getMedicationId());
        }
        if (dose.getCompartmentId() != null) {
            BoxCompartment compartment = compartment(dose.getCompartmentId());
            requireBoxWrite(compartment.getBoxId());
            sameOwner(dose.getMedicationId(), compartment.getMedicationId());
        }
        if (!"app".equals(dose.getConfirmedBy())) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "User tokens may only confirm doses through the app");
        }
    }

    public void requireReportRead(AdherenceReport report) {
        if (report.getPrescriptionId() == null) {
            requirePatientRead(report.getPatientId());
        } else {
            requirePrescriptionRead(report.getPrescriptionId());
            sameOwner(
                    prescription(report.getPrescriptionId()).getPatientId(), report.getPatientId());
        }
    }

    public void requireReportWrite(AdherenceReport report) {
        requirePrescriptionWrite(report.getPrescriptionId());
        sameOwner(prescription(report.getPrescriptionId()).getPatientId(), report.getPatientId());
    }

    public static void sameOwner(UUID existing, UUID submitted) {
        CurrentUser.require(existing != null && Objects.equals(existing, submitted));
    }

    public static void requiredId(UUID id) {
        if (id == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A resource ID is required");
        }
    }

    public static ResponseStatusException notFound() {
        return new ResponseStatusException(HttpStatus.NOT_FOUND, "Resource not found");
    }
}
