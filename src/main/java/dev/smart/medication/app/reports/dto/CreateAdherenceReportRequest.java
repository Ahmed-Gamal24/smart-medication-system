package dev.smart.medication.app.reports.dto;

import java.time.LocalDate;
import java.util.UUID;

public class CreateAdherenceReportRequest {

    @jakarta.validation.constraints.NotNull private UUID patientId;
    @jakarta.validation.constraints.NotNull private UUID prescriptionId;
    @jakarta.validation.constraints.NotNull private LocalDate reportDate;

    @jakarta.validation.constraints.NotNull
    @jakarta.validation.constraints.DecimalMin("0")
    @jakarta.validation.constraints.DecimalMax("100")
    private Float adherencePercentage;

    @jakarta.validation.constraints.Size(max = 255)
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
