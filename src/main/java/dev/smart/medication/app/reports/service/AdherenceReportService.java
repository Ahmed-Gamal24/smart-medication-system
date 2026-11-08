package dev.smart.medication.app.reports.service;

import dev.smart.medication.app.auth.security.AccessPolicy;
import dev.smart.medication.app.auth.security.CurrentUser;
import dev.smart.medication.app.reports.entity.AdherenceReport;
import dev.smart.medication.app.reports.repository.AdherenceReportRepository;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.UUID;

@Service
@Transactional
public class AdherenceReportService {

    private final AccessPolicy access;
    private final CurrentUser current;

    private final AdherenceReportRepository adherenceReportRepository;

    public AdherenceReportService(
            AdherenceReportRepository adherenceReportRepository,
            AccessPolicy access,
            CurrentUser current) {
        this.access = access;
        this.current = current;
        this.adherenceReportRepository = adherenceReportRepository;
    }

    public AdherenceReport createAdherenceReport(AdherenceReport adherenceReport) {
        access.requireReportWrite(adherenceReport);
        return adherenceReportRepository.save(adherenceReport);
    }

    public List<AdherenceReport> getAllAdherenceReports() {
        return current.hasRole("doctor")
                ? adherenceReportRepository.findByPrescriptionIdIn(
                        access.readablePrescriptionIds(),
                        dev.smart.medication.app.common.ListWindow.request())
                : adherenceReportRepository.findByPatientIdIn(
                        access.readablePatientIds(),
                        dev.smart.medication.app.common.ListWindow.request());
    }

    public List<AdherenceReport> getReportsByPatientId(UUID patientId) {
        return access.canReadPatient(patientId)
                ? adherenceReportRepository.findByPatientId(
                        patientId, dev.smart.medication.app.common.ListWindow.request())
                : List.of();
    }

    public AdherenceReport getAdherenceReportById(UUID id) {
        AdherenceReport value =
                adherenceReportRepository.findById(id).orElseThrow(AccessPolicy::notFound);
        access.requireReportRead(value);
        return value;
    }

    public AdherenceReport updateAdherenceReport(UUID id, AdherenceReport updatedReport) {
        AdherenceReport existing = getAdherenceReportById(id);
        access.requireReportWrite(existing);
        AccessPolicy.sameOwner(existing.getPrescriptionId(), updatedReport.getPrescriptionId());
        AccessPolicy.sameOwner(existing.getPatientId(), updatedReport.getPatientId());
        existing.setPatientId(updatedReport.getPatientId());
        existing.setPrescriptionId(updatedReport.getPrescriptionId());
        existing.setReportDate(updatedReport.getReportDate());
        existing.setAdherencePercentage(updatedReport.getAdherencePercentage());
        existing.setAiInsights(updatedReport.getAiInsights());
        return adherenceReportRepository.save(existing);
    }

    public void deleteAdherenceReport(UUID id) {
        AdherenceReport existing = getAdherenceReportById(id);
        access.requireReportWrite(existing);
        adherenceReportRepository.delete(existing);
    }
}
