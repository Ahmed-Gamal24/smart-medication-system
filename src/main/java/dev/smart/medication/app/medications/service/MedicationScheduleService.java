package dev.smart.medication.app.medications.service;

import dev.smart.medication.app.auth.security.AccessPolicy;
import dev.smart.medication.app.medications.entity.MedicationSchedule;
import dev.smart.medication.app.medications.repository.MedicationScheduleRepository;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.UUID;

@Service
@Transactional
public class MedicationScheduleService {

    private final AccessPolicy access;

    private final MedicationScheduleRepository medicationScheduleRepository;

    public MedicationScheduleService(
            MedicationScheduleRepository medicationScheduleRepository, AccessPolicy access) {
        this.access = access;
        this.medicationScheduleRepository = medicationScheduleRepository;
    }

    public MedicationSchedule createMedicationSchedule(MedicationSchedule medicationSchedule) {
        access.requireMedicationWrite(medicationSchedule.getMedicationId());
        return medicationScheduleRepository.save(medicationSchedule);
    }

    public List<MedicationSchedule> getAllMedicationSchedules() {
        return medicationScheduleRepository.findByMedicationIdIn(
                access.readableMedicationIds(),
                dev.smart.medication.app.common.ListWindow.request());
    }

    public MedicationSchedule getMedicationScheduleById(UUID id) {
        MedicationSchedule value =
                medicationScheduleRepository.findById(id).orElseThrow(AccessPolicy::notFound);
        access.requireMedicationRead(value.getMedicationId());
        return value;
    }

    public MedicationSchedule updateMedicationSchedule(
            UUID id, MedicationSchedule updatedSchedule) {
        MedicationSchedule existing = getMedicationScheduleById(id);
        access.requireMedicationWrite(existing.getMedicationId());
        AccessPolicy.sameOwner(existing.getMedicationId(), updatedSchedule.getMedicationId());
        existing.setMedicationId(updatedSchedule.getMedicationId());
        existing.setScheduledTime(updatedSchedule.getScheduledTime());
        existing.setFrequency(updatedSchedule.getFrequency());
        existing.setActive(updatedSchedule.isActive());
        return medicationScheduleRepository.save(existing);
    }

    public void deleteMedicationSchedule(UUID id) {
        MedicationSchedule existing = getMedicationScheduleById(id);
        access.requireMedicationWrite(existing.getMedicationId());
        existing.setActive(false);
        medicationScheduleRepository.save(existing);
    }
}
