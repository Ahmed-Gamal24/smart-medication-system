package dev.smart.medication.app.reports.repository;

import dev.smart.medication.app.reports.entity.AdherenceReport;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;
import java.util.UUID;

public interface AdherenceReportRepository extends JpaRepository<AdherenceReport, UUID> {

    List<AdherenceReport> findByPatientId(UUID patientId);

    List<AdherenceReport> findByPatientId(
            UUID patientId, org.springframework.data.domain.Pageable window);

    List<AdherenceReport> findByPatientIdIn(Collection<UUID> patientIds);

    List<AdherenceReport> findByPatientIdIn(
            Collection<UUID> patientIds, org.springframework.data.domain.Pageable window);

    List<AdherenceReport> findByPrescriptionIdIn(Collection<UUID> prescriptionIds);

    List<AdherenceReport> findByPrescriptionIdIn(
            Collection<UUID> prescriptionIds, org.springframework.data.domain.Pageable window);
}
