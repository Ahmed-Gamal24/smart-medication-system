package dev.smart.medication.app.medications.repository;

import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;

import dev.smart.medication.app.medications.entity.MedicationSchedule;

public interface MedicationScheduleRepository extends JpaRepository<MedicationSchedule, UUID> {

}
