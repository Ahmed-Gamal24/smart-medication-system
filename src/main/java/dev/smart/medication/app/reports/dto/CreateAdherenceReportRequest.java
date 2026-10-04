package dev.smart.medication.app.reports.dto;

import java.time.LocalDate;
import java.util.UUID;

public class CreateAdherenceReportRequest {

    private UUID patientId;
    private UUID prescriptionId;
    private LocalDate reportDate;
    private Float adherencePercentage;
    private String aiInsights;

    public UUID getPatientId() {
        return patientId;
    }

    public void setPatientId(UUID patientId) {
        this.patientId = patientId;
    }

    public UUID getPrescriptionId() {
        return prescriptionId;
    }

    public void setPrescriptionId(UUID prescriptionId) {
        this.prescriptionId = prescriptionId;
    }

    public LocalDate getReportDate() {
        return reportDate;
    }

    public void setReportDate(LocalDate reportDate) {
        this.reportDate = reportDate;
    }

    public Float getAdherencePercentage() {
        return adherencePercentage;
    }

    public void setAdherencePercentage(Float adherencePercentage) {
        this.adherencePercentage = adherencePercentage;
    }

    public String getAiInsights() {
        return aiInsights;
    }

    public void setAiInsights(String aiInsights) {
        this.aiInsights = aiInsights;
    }
}
