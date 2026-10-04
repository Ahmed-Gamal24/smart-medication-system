package dev.smart.medication.app.doserecords.repository;

import java.util.List;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;

import dev.smart.medication.app.doserecords.entity.DoseRecord;

public interface DoseRecordRepository extends JpaRepository<DoseRecord, UUID> {

    List<DoseRecord> findByPatientId(UUID patientId);
}
