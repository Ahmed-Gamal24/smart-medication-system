package dev.smart.medication.app.prescriptions.service;

import dev.smart.medication.app.auth.security.AccessPolicy;
import dev.smart.medication.app.auth.security.CurrentUser;
import dev.smart.medication.app.prescriptions.entity.Prescription;
import dev.smart.medication.app.prescriptions.repository.PrescriptionRepository;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.UUID;

@Service
@Transactional
public class PrescriptionService {

    private final AccessPolicy access;
    private final CurrentUser current;

    private final PrescriptionRepository prescriptionRepository;

    public PrescriptionService(
            PrescriptionRepository prescriptionRepository,
            AccessPolicy access,
            CurrentUser current) {
        this.access = access;
        this.current = current;
        this.prescriptionRepository = prescriptionRepository;
    }

    public Prescription createPrescription(Prescription prescription) {
        validateDates(prescription);
        access.requirePrescriptionWrite(prescription);
        access.requireUserRole(prescription.getPatientId(), "patient");
        return prescriptionRepository.save(prescription);
    }

    public List<Prescription> getAllPrescriptions() {
        return prescriptionRepository.findByPatientIdIn(
                access.readablePatientIds(), dev.smart.medication.app.common.ListWindow.request());
    }

    public Prescription getPrescriptionById(UUID id) {
        Prescription value =
                prescriptionRepository.findById(id).orElseThrow(AccessPolicy::notFound);
        CurrentUser.require(access.canReadPrescription(value));
        return value;
    }

    public Prescription updatePrescription(UUID id, Prescription updatedPrescription) {
        Prescription existing = getPrescriptionById(id);
        access.requirePrescriptionWrite(existing);
        AccessPolicy.sameOwner(existing.getDoctorId(), updatedPrescription.getDoctorId());
        AccessPolicy.sameOwner(existing.getPatientId(), updatedPrescription.getPatientId());
        existing.setDoctorId(updatedPrescription.getDoctorId());
        existing.setPatientId(updatedPrescription.getPatientId());
        validateDates(updatedPrescription);
        existing.setDiagnosis(updatedPrescription.getDiagnosis());
        existing.setNotes(updatedPrescription.getNotes());
        existing.setStartDate(updatedPrescription.getStartDate());
        existing.setEndDate(updatedPrescription.getEndDate());
        existing.setStatus(updatedPrescription.getStatus());
        return prescriptionRepository.save(existing);
    }

    private void validateDates(Prescription prescription) {
        if (prescription.getStartDate() == null
                || prescription.getEndDate() != null
                        && prescription.getEndDate().isBefore(prescription.getStartDate()))
            throw new org.springframework.web.server.ResponseStatusException(
                    org.springframework.http.HttpStatus.BAD_REQUEST,
                    "Prescription dates are invalid");
    }

    public void deletePrescription(UUID id) {
        Prescription existing = getPrescriptionById(id);
        access.requirePrescriptionWrite(existing);
        existing.setStatus("cancelled");
        prescriptionRepository.save(existing);
    }
}
