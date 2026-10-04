package dev.smart.medication.app.medications.service;

import java.util.List;
import java.util.UUID;

import org.springframework.stereotype.Service;

import dev.smart.medication.app.medications.entity.MedicationSchedule;
import dev.smart.medication.app.medications.repository.MedicationScheduleRepository;

@Service
public class MedicationScheduleService {

    private final MedicationScheduleRepository medicationScheduleRepository;

    public MedicationScheduleService(MedicationScheduleRepository medicationScheduleRepository) {
        this.medicationScheduleRepository = medicationScheduleRepository;
    }

    public MedicationSchedule createMedicationSchedule(MedicationSchedule medicationSchedule) {
        return medicationScheduleRepository.save(medicationSchedule);
    }

    public List<MedicationSchedule> getAllMedicationSchedules() {
        return medicationScheduleRepository.findAll();
    }

    public MedicationSchedule getMedicationScheduleById(UUID id) {
        return medicationScheduleRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Medication schedule not found"));
    }

    public MedicationSchedule updateMedicationSchedule(UUID id, MedicationSchedule updatedSchedule) {
        MedicationSchedule existing = getMedicationScheduleById(id);
        existing.setMedicationId(updatedSchedule.getMedicationId());
        existing.setScheduledTime(updatedSchedule.getScheduledTime());
        existing.setFrequency(updatedSchedule.getFrequency());
        existing.setActive(updatedSchedule.isActive());
        return medicationScheduleRepository.save(existing);
    }

    public void deleteMedicationSchedule(UUID id) {
        MedicationSchedule existing = getMedicationScheduleById(id);
        medicationScheduleRepository.delete(existing);
    }
}
