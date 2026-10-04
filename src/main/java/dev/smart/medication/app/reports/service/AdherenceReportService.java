package dev.smart.medication.app.reports.service;

import java.util.List;
import java.util.UUID;

import org.springframework.stereotype.Service;

import dev.smart.medication.app.reports.entity.AdherenceReport;
import dev.smart.medication.app.reports.repository.AdherenceReportRepository;

@Service
public class AdherenceReportService {

    private final AdherenceReportRepository adherenceReportRepository;

    public AdherenceReportService(AdherenceReportRepository adherenceReportRepository) {
        this.adherenceReportRepository = adherenceReportRepository;
    }

    public AdherenceReport createAdherenceReport(AdherenceReport adherenceReport) {
        return adherenceReportRepository.save(adherenceReport);
    }

    public List<AdherenceReport> getAllAdherenceReports() {
        return adherenceReportRepository.findAll();
    }

    public List<AdherenceReport> getReportsByPatientId(UUID patientId) {
        return adherenceReportRepository.findByPatientId(patientId);
    }

    public AdherenceReport getAdherenceReportById(UUID id) {
        return adherenceReportRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Adherence report not found"));
    }

    public AdherenceReport updateAdherenceReport(UUID id, AdherenceReport updatedReport) {
        AdherenceReport existing = getAdherenceReportById(id);
        existing.setPatientId(updatedReport.getPatientId());
        existing.setPrescriptionId(updatedReport.getPrescriptionId());
        existing.setReportDate(updatedReport.getReportDate());
        existing.setAdherencePercentage(updatedReport.getAdherencePercentage());
        existing.setAiInsights(updatedReport.getAiInsights());
        return adherenceReportRepository.save(existing);
    }

    public void deleteAdherenceReport(UUID id) {
        AdherenceReport existing = getAdherenceReportById(id);
        adherenceReportRepository.delete(existing);
    }
}
