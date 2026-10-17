package dev.smart.medication.app.doserecords.repository;

import dev.smart.medication.app.doserecords.entity.DoseRecord;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;
import java.util.UUID;

public interface DoseRecordRepository extends JpaRepository<DoseRecord, UUID> {

    List<DoseRecord> findByPatientId(UUID patientId);

    List<DoseRecord> findByPatientId(
            UUID patientId, org.springframework.data.domain.Pageable window);

    @org.springframework.data.jpa.repository.Query(
            """
            select d from DoseRecord d, Medication m, Prescription p
            where d.medicationId = m.id and m.prescriptionId = p.id
              and d.patientId = p.patientId and p.id in :prescriptionIds
            """)
    List<DoseRecord> findReadableByPrescriptionIds(Collection<UUID> prescriptionIds);

    @org.springframework.data.jpa.repository.Query(
            "select d from DoseRecord d, Medication m, Prescription p where d.medicationId = m.id"
                + " and m.prescriptionId = p.id and d.patientId = p.patientId and p.id in"
                + " :prescriptionIds")
    List<DoseRecord> findReadableByPrescriptionIds(
            Collection<UUID> prescriptionIds, org.springframework.data.domain.Pageable window);
}
