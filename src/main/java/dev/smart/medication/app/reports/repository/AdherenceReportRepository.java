package dev.smart.medication.app.reports.repository;

import java.util.List;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;

import dev.smart.medication.app.reports.entity.AdherenceReport;

public interface AdherenceReportRepository extends JpaRepository<AdherenceReport, UUID> {

    List<AdherenceReport> findByPatientId(UUID patientId);
}
