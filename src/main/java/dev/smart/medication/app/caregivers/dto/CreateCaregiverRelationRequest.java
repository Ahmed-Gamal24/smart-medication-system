package dev.smart.medication.app.caregivers.dto;

import jakarta.validation.constraints.NotNull;

import java.util.UUID;

public class CreateCaregiverRelationRequest {

    @NotNull private UUID caregiverUserId;
    @NotNull private UUID patientUserId;

    @jakarta.validation.constraints.Size(max = 255)
    private String relationType;

    private String status;
    private boolean canReceiveAlerts;
    private String linkedAt;

    @jakarta.validation.constraints.Size(max = 255)
    private String respondedAt;

    public UUID getCaregiverUserId() {
        return caregiverUserId;
    }

    public void setCaregiverUserId(UUID caregiverUserId) {
        this.caregiverUserId = caregiverUserId;
    }

    public UUID getPatientUserId() {
        return patientUserId;
    }

    public void setPatientUserId(UUID patientUserId) {
        this.patientUserId = patientUserId;
    }

    public String getRelationType() {
        return relationType;
    }

    public void setRelationType(String relationType) {
        this.relationType = relationType;
    }

    public String getStatus() {
        return status;
    }

    public void setStatus(String status) {
        this.status = status;
    }

    public boolean isCanReceiveAlerts() {
        return canReceiveAlerts;
    }

    public void setCanReceiveAlerts(boolean canReceiveAlerts) {
        this.canReceiveAlerts = canReceiveAlerts;
    }

    public String getLinkedAt() {
        return linkedAt;
    }

    public void setLinkedAt(String linkedAt) {
        this.linkedAt = linkedAt;
    }

    public String getRespondedAt() {
        return respondedAt;
    }

    public void setRespondedAt(String respondedAt) {
        this.respondedAt = respondedAt;
    }
}
