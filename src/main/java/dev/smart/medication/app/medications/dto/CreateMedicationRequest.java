package dev.smart.medication.app.medications.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

import java.util.UUID;

public class CreateMedicationRequest {

    @NotNull private UUID prescriptionId;

    @NotNull
    @jakarta.validation.constraints.Size(max = 255)
    private String drugName;

    @NotNull private String dosage;

    @jakarta.validation.constraints.Size(max = 50)
    private String unit;

    private boolean withFood;

    @jakarta.validation.constraints.Size(max = 255)
    private String mealTiming;

    private String instructions;

    @Min(1)
    private Integer totalDays;

    private Integer refillReminderDays = 3;

    private boolean isActive = true;

    public UUID getPrescriptionId() {
        return prescriptionId;
    }

    public void setPrescriptionId(UUID prescriptionId) {
        this.prescriptionId = prescriptionId;
    }

    public String getDrugName() {
        return drugName;
    }

    public void setDrugName(String drugName) {
        this.drugName = drugName;
    }

    public String getDosage() {
        return dosage;
    }

    public void setDosage(String dosage) {
        this.dosage = dosage;
    }

    public String getUnit() {
        return unit;
    }

    public void setUnit(String unit) {
        this.unit = unit;
    }

    public boolean isWithFood() {
        return withFood;
    }

    public void setWithFood(boolean withFood) {
        this.withFood = withFood;
    }

    public String getMealTiming() {
        return mealTiming;
    }

    public void setMealTiming(String mealTiming) {
        this.mealTiming = mealTiming;
    }

    public String getInstructions() {
        return instructions;
    }

    public void setInstructions(String instructions) {
        this.instructions = instructions;
    }

    public Integer getTotalDays() {
        return totalDays;
    }

    public void setTotalDays(Integer totalDays) {
        this.totalDays = totalDays;
    }

    public Integer getRefillReminderDays() {
        return refillReminderDays;
    }

    public void setRefillReminderDays(Integer refillReminderDays) {
        this.refillReminderDays = refillReminderDays;
    }

    public boolean isActive() {
        return isActive;
    }

    public void setActive(boolean active) {
        isActive = active;
    }
}
