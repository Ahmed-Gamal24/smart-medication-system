package dev.smart.medication.app.notifications.dto;

import java.time.OffsetDateTime;
import java.util.UUID;

public class CreateNotificationRequest {

    private UUID userId;
    private UUID doseRecordId;
    private String type;
    private String title;
    private String body;
    private String message;
    private boolean isRead;
    private OffsetDateTime readAt;

    public UUID getUserId() {
        return userId;
    }

    public void setUserId(UUID userId) {
        this.userId = userId;
    }

    public UUID getDoseRecordId() {
        return doseRecordId;
    }

    public void setDoseRecordId(UUID doseRecordId) {
        this.doseRecordId = doseRecordId;
    }

    public String getType() {
        return type;
    }

    public void setType(String type) {
        this.type = type;
    }

    public String getTitle() {
        return title;
    }

    public void setTitle(String title) {
        this.title = title;
    }

    public String getBody() {
        return body;
    }

    public void setBody(String body) {
        this.body = body;
    }

    public String getMessage() {
        return message;
    }

    public void setMessage(String message) {
        this.message = message;
    }

    public boolean isRead() {
        return isRead;
    }

    public void setRead(boolean read) {
        isRead = read;
    }

    public OffsetDateTime getReadAt() {
        return readAt;
    }

    public void setReadAt(OffsetDateTime readAt) {
        this.readAt = readAt;
    }
}
