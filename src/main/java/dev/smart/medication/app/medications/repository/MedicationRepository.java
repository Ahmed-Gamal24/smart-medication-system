package dev.smart.medication.app.medications.repository;

import dev.smart.medication.app.medications.entity.Medication;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;
import java.util.UUID;

public interface MedicationRepository extends JpaRepository<Medication, UUID> {

    List<Medication> findByPrescriptionIdIn(Collection<UUID> prescriptionIds);

    List<Medication> findByPrescriptionIdIn(
            Collection<UUID> prescriptionIds, org.springframework.data.domain.Pageable window);
}
