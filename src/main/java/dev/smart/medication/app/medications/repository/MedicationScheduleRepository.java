package dev.smart.medication.app.medications.repository;

import dev.smart.medication.app.medications.entity.MedicationSchedule;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;
import java.util.UUID;

public interface MedicationScheduleRepository extends JpaRepository<MedicationSchedule, UUID> {

    List<MedicationSchedule> findByMedicationIdIn(Collection<UUID> medicationIds);

    List<MedicationSchedule> findByMedicationIdIn(
            Collection<UUID> medicationIds, org.springframework.data.domain.Pageable window);
}
