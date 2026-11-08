package dev.smart.medication.app.medications.service;

import dev.smart.medication.app.auth.security.AccessPolicy;
import dev.smart.medication.app.medications.entity.Medication;
import dev.smart.medication.app.medications.repository.MedicationRepository;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.UUID;

@Service
@Transactional
public class MedicationService {

    private final AccessPolicy access;

    private final MedicationRepository medicationRepository;

    public MedicationService(MedicationRepository medicationRepository, AccessPolicy access) {
        this.access = access;
        this.medicationRepository = medicationRepository;
    }

    public Medication createMedication(Medication medication) {
        access.requirePrescriptionWrite(medication.getPrescriptionId());
        return medicationRepository.save(medication);
    }

    public List<Medication> getAllMedications() {
        return medicationRepository.findByPrescriptionIdIn(
                access.readablePrescriptionIds(),
                dev.smart.medication.app.common.ListWindow.request());
    }

    public Medication getMedicationById(UUID id) {
        Medication value = medicationRepository.findById(id).orElseThrow(AccessPolicy::notFound);
        access.requirePrescriptionRead(value.getPrescriptionId());
        return value;
    }

    public Medication updateMedication(UUID id, Medication updatedMedication) {
        Medication existing = getMedicationById(id);
        access.requirePrescriptionWrite(existing.getPrescriptionId());
        AccessPolicy.sameOwner(existing.getPrescriptionId(), updatedMedication.getPrescriptionId());
        existing.setPrescriptionId(updatedMedication.getPrescriptionId());
        existing.setDrugName(updatedMedication.getDrugName());
        existing.setDosage(updatedMedication.getDosage());
        existing.setUnit(updatedMedication.getUnit());
        existing.setWithFood(updatedMedication.isWithFood());
        existing.setMealTiming(updatedMedication.getMealTiming());
        existing.setInstructions(updatedMedication.getInstructions());
        existing.setTotalDays(updatedMedication.getTotalDays());
        existing.setRefillReminderDays(updatedMedication.getRefillReminderDays());
        existing.setActive(updatedMedication.isActive());
        return medicationRepository.save(existing);
    }

    public void deleteMedication(UUID id) {
        Medication existing = getMedicationById(id);
        access.requirePrescriptionWrite(existing.getPrescriptionId());
        existing.setActive(false);
        medicationRepository.save(existing);
    }
}
