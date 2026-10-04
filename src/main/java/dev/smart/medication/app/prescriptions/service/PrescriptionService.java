package dev.smart.medication.app.prescriptions.service;

import java.util.List;
import java.util.UUID;

import org.springframework.stereotype.Service;

import dev.smart.medication.app.prescriptions.entity.Prescription;
import dev.smart.medication.app.prescriptions.repository.PrescriptionRepository;

@Service
public class PrescriptionService {

    private final PrescriptionRepository prescriptionRepository;

    public PrescriptionService(PrescriptionRepository prescriptionRepository) {
        this.prescriptionRepository = prescriptionRepository;
    }

    public Prescription createPrescription(Prescription prescription) {
        return prescriptionRepository.save(prescription);
    }

    public List<Prescription> getAllPrescriptions() {
        return prescriptionRepository.findAll();
    }

    public Prescription getPrescriptionById(UUID id) {
        return prescriptionRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Prescription not found"));
    }

    public Prescription updatePrescription(UUID id, Prescription updatedPrescription) {
        Prescription existing = getPrescriptionById(id);
        existing.setDoctorId(updatedPrescription.getDoctorId());
        existing.setPatientId(updatedPrescription.getPatientId());
        existing.setDiagnosis(updatedPrescription.getDiagnosis());
        existing.setNotes(updatedPrescription.getNotes());
        existing.setStartDate(updatedPrescription.getStartDate());
        existing.setEndDate(updatedPrescription.getEndDate());
        existing.setStatus(updatedPrescription.getStatus());
        return prescriptionRepository.save(existing);
    }

    public void deletePrescription(UUID id) {
        Prescription existing = getPrescriptionById(id);
        prescriptionRepository.delete(existing);
    }
}
