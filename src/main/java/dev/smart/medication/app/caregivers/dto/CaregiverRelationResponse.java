package dev.smart.medication.app.caregivers.dto;

import java.time.OffsetDateTime;
import java.util.UUID;

public class CaregiverRelationResponse {

    private String caregiverName;
    private String patientName;

    public String getCaregiverName() {
        return caregiverName;
    }

    public void setCaregiverName(String value) {
        caregiverName = value;
    }

    public String getPatientName() {
        return patientName;
    }

    public void setPatientName(String value) {
        patientName = value;
    }

    private UUID id;
    private UUID caregiverUserId;
    private UUID patientUserId;
    private String relationType;
    private String status;
    private boolean canReceiveAlerts;
    private OffsetDateTime linkedAt;
    private OffsetDateTime respondedAt;

    public UUID getId() {
        return id;
    }

    public void setId(UUID id) {
        this.id = id;
    }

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

    public OffsetDateTime getLinkedAt() {
        return linkedAt;
    }

    public void setLinkedAt(OffsetDateTime linkedAt) {
        this.linkedAt = linkedAt;
    }

    public OffsetDateTime getRespondedAt() {
        return respondedAt;
    }

    public void setRespondedAt(OffsetDateTime respondedAt) {
        this.respondedAt = respondedAt;
    }
}
