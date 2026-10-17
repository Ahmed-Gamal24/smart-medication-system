package dev.smart.medication.app.smartbox.dto;

import jakarta.validation.constraints.NotNull;

import java.time.OffsetDateTime;
import java.util.UUID;

public class CreateBoxLogRequest {

    @NotNull private UUID compartmentId;

    @jakarta.validation.constraints.Size(max = 255)
    private String eventType;

    private String triggeredBy;
    private OffsetDateTime eventTime;
    private OffsetDateTime syncedAt;

    public UUID getCompartmentId() {
        return compartmentId;
    }

    public void setCompartmentId(UUID compartmentId) {
        this.compartmentId = compartmentId;
    }

    public String getEventType() {
        return eventType;
    }

    public void setEventType(String eventType) {
        this.eventType = eventType;
    }

    public String getTriggeredBy() {
        return triggeredBy;
    }

    public void setTriggeredBy(String triggeredBy) {
        this.triggeredBy = triggeredBy;
    }

    public OffsetDateTime getEventTime() {
        return eventTime;
    }

    public void setEventTime(OffsetDateTime eventTime) {
        this.eventTime = eventTime;
    }

    public OffsetDateTime getSyncedAt() {
        return syncedAt;
    }

    public void setSyncedAt(OffsetDateTime syncedAt) {
        this.syncedAt = syncedAt;
    }
}
