package dev.smart.medication.app.smartbox.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;

import org.hibernate.annotations.UuidGenerator;

import java.time.OffsetDateTime;
import java.util.UUID;

@Entity
@Table(name = "smart_boxes")
public class SmartBox {

    @Id @UuidGenerator private UUID id;

    @Column(name = "patient_id", nullable = false)
    private UUID patientId;

    @Column(name = "device_serial", nullable = false, unique = true)
    private String deviceSerialNumber;

    // Some deployments/schema versions have `device_serial_number` as a separate
    // NOT NULL column.
    // Map it as a second column and keep in sync with `deviceSerialNumber` so
    // inserts satisfy either schema.
    @Column(name = "device_serial_number", insertable = true, updatable = true, nullable = false)
    private String deviceSerialNumberDuplicate;

    @Column(name = "device_name")
    private String deviceName;

    @Column(name = "firmware_version")
    private String firmwareVersion;

    @Column(name = "wifi_ssid")
    private String wifiSsid;

    @Column(name = "is_online")
    private boolean isOnline;

    @Column(name = "is_paired", nullable = false, insertable = true, updatable = true)
    private boolean isPaired = false;

    @Column(name = "last_seen_at")
    private OffsetDateTime lastSeenAt;

    @Column(name = "registered_at", updatable = false)
    private OffsetDateTime registeredAt;

    @Column(name = "created_at", updatable = false)
    private OffsetDateTime createdAt;

    public UUID getId() {
        return id;
    }

    public void setId(UUID id) {
        this.id = id;
    }

    public UUID getPatientId() {
        return patientId;
    }

    public void setPatientId(UUID patientId) {
        this.patientId = patientId;
    }

    public String getDeviceSerialNumber() {
        return deviceSerialNumber;
    }

    public void setDeviceSerialNumber(String deviceSerialNumber) {
        this.deviceSerialNumber = deviceSerialNumber;
        this.deviceSerialNumberDuplicate = deviceSerialNumber;
    }

    public String getDeviceSerialNumberDuplicate() {
        return deviceSerialNumberDuplicate;
    }

    public void setDeviceSerialNumberDuplicate(String deviceSerialNumberDuplicate) {
        this.deviceSerialNumberDuplicate = deviceSerialNumberDuplicate;
        if (this.deviceSerialNumber == null) {
            this.deviceSerialNumber = deviceSerialNumberDuplicate;
        }
    }

    public String getDeviceName() {
        return deviceName;
    }

    public void setDeviceName(String deviceName) {
        this.deviceName = deviceName;
    }

    public String getFirmwareVersion() {
        return firmwareVersion;
    }

    public void setFirmwareVersion(String firmwareVersion) {
        this.firmwareVersion = firmwareVersion;
    }

    public String getWifiSsid() {
        return wifiSsid;
    }

    public void setWifiSsid(String wifiSsid) {
        this.wifiSsid = wifiSsid;
    }

    public boolean isOnline() {
        return isOnline;
    }

    public void setOnline(boolean online) {
        isOnline = online;
    }

    public boolean isPaired() {
        return isPaired;
    }

    public void setPaired(boolean paired) {
        isPaired = paired;
    }

    public OffsetDateTime getLastSeenAt() {
        return lastSeenAt;
    }

    public void setLastSeenAt(OffsetDateTime lastSeenAt) {
        this.lastSeenAt = lastSeenAt;
    }

    public OffsetDateTime getRegisteredAt() {
        return registeredAt;
    }

    public void setRegisteredAt(OffsetDateTime registeredAt) {
        this.registeredAt = registeredAt;
    }

    public OffsetDateTime getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(OffsetDateTime createdAt) {
        this.createdAt = createdAt;
    }

    @PrePersist
    public void prePersist() {
        // ensure both serial columns populated to satisfy varying schemas
        if (this.deviceSerialNumber == null && this.deviceSerialNumberDuplicate != null) {
            this.deviceSerialNumber = this.deviceSerialNumberDuplicate;
        }
        if (this.deviceSerialNumberDuplicate == null && this.deviceSerialNumber != null) {
            this.deviceSerialNumberDuplicate = this.deviceSerialNumber;
        }
        // Creation timestamps are instants, independent of the JVM default timezone.
        if (this.createdAt == null) {
            this.createdAt = OffsetDateTime.now(java.time.ZoneOffset.UTC);
        }
        if (this.registeredAt == null) {
            this.registeredAt = this.createdAt;
        }
    }

    @PreUpdate
    public void preUpdate() {
        if (this.deviceSerialNumber == null && this.deviceSerialNumberDuplicate != null) {
            this.deviceSerialNumber = this.deviceSerialNumberDuplicate;
        }
        if (this.deviceSerialNumberDuplicate == null && this.deviceSerialNumber != null) {
            this.deviceSerialNumberDuplicate = this.deviceSerialNumber;
        }
    }
}
