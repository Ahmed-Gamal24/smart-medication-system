package dev.smart.medication.app.medications.dto;

import jakarta.validation.constraints.NotNull;

import java.util.UUID;

public class CreateMedicationScheduleRequest {

    @NotNull private UUID medicationId;

    @jakarta.validation.constraints.NotBlank
    @jakarta.validation.constraints.Pattern(regexp = "([01][0-9]|2[0-3]):[0-5][0-9]:[0-5][0-9]")
    @jakarta.validation.constraints.Size(max = 255)
    private String scheduledTime;

    @jakarta.validation.constraints.NotBlank
    @jakarta.validation.constraints.Pattern(regexp = "daily|specific_days|as_needed")
    private String frequency;

    private boolean isActive = true;

    public UUID getMedicationId() {
        return medicationId;
    }

    public void setMedicationId(UUID medicationId) {
        this.medicationId = medicationId;
    }

    public String getScheduledTime() {
        return scheduledTime;
    }

    public void setScheduledTime(String scheduledTime) {
        this.scheduledTime = scheduledTime;
    }

    public String getFrequency() {
        return frequency;
    }

    public void setFrequency(String frequency) {
        this.frequency = frequency;
    }

    public boolean isActive() {
        return isActive;
    }

    public void setActive(boolean active) {
        isActive = active;
    }
}
