package dev.smart.medication.app.medications.service;

import java.util.List;
import java.util.UUID;

import org.springframework.stereotype.Service;

import dev.smart.medication.app.medications.entity.Medication;
import dev.smart.medication.app.medications.repository.MedicationRepository;

@Service
public class MedicationService {

    private final MedicationRepository medicationRepository;

    public MedicationService(MedicationRepository medicationRepository) {
        this.medicationRepository = medicationRepository;
    }

    public Medication createMedication(Medication medication) {
        return medicationRepository.save(medication);
    }

    public List<Medication> getAllMedications() {
        return medicationRepository.findAll();
    }

    public Medication getMedicationById(UUID id) {
        return medicationRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Medication not found"));
    }

    public Medication updateMedication(UUID id, Medication updatedMedication) {
        Medication existing = getMedicationById(id);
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
        medicationRepository.delete(existing);
    }
}
