package dev.smart.medication.app.smartbox.dto;

import java.time.OffsetDateTime;
import java.util.UUID;

public class BoxCompartmentResponse {

    private String drugName;
    private String dosage;

    public String getDrugName() {
        return drugName;
    }

    public void setDrugName(String value) {
        drugName = value;
    }

    public String getDosage() {
        return dosage;
    }

    public void setDosage(String value) {
        dosage = value;
    }

    private UUID id;
    private UUID boxId;
    private UUID medicationId;
    private Integer compartmentNumber;
    private boolean isLocked;
    private OffsetDateTime lastOpenedAt;

    public UUID getId() {
        return id;
    }

    public void setId(UUID id) {
        this.id = id;
    }

    public UUID getBoxId() {
        return boxId;
    }

    public void setBoxId(UUID boxId) {
        this.boxId = boxId;
    }

    public UUID getMedicationId() {
        return medicationId;
    }

    public void setMedicationId(UUID medicationId) {
        this.medicationId = medicationId;
    }

    public Integer getCompartmentNumber() {
        return compartmentNumber;
    }

    public void setCompartmentNumber(Integer compartmentNumber) {
        this.compartmentNumber = compartmentNumber;
    }

    public boolean isLocked() {
        return isLocked;
    }

    public void setLocked(boolean locked) {
        isLocked = locked;
    }

    public OffsetDateTime getLastOpenedAt() {
        return lastOpenedAt;
    }

    public void setLastOpenedAt(OffsetDateTime lastOpenedAt) {
        this.lastOpenedAt = lastOpenedAt;
    }
}
