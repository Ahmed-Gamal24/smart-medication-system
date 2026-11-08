package dev.smart.medication.app.caregivers.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import org.hibernate.annotations.UuidGenerator;

import java.time.OffsetDateTime;
import java.util.UUID;

@Entity
@Table(name = "caregiver_relations")
public class CaregiverRelation {

    @Id @UuidGenerator private UUID id;

    @Column(name = "caregiver_user_id", nullable = false)
    private UUID caregiverUserId;

    @Column(name = "patient_user_id", nullable = false)
    private UUID patientUserId;

    @org.hibernate.annotations.Formula(
            "(select u.full_name from users u where u.id = caregiver_user_id)")
    private String caregiverName;

    @org.hibernate.annotations.Formula(
            "(select u.full_name from users u where u.id = patient_user_id)")
    private String patientName;

    public String getCaregiverName() {
        return caregiverName;
    }

    public String getPatientName() {
        return patientName;
    }

    @Column(name = "relation_type")
    private String relationType;

    @Column(name = "status")
    private String status;

    @Column(name = "can_receive_alerts")
    private boolean canReceiveAlerts;

    @Column(name = "linked_at")
    private OffsetDateTime linkedAt;

    @Column(name = "responded_at")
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
