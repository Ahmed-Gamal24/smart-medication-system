package dev.smart.medication.app.doctors.dto;

import jakarta.validation.constraints.NotNull;

import java.util.UUID;

public class CreateDoctorProfileRequest {

    @NotNull private UUID userId;

    @jakarta.validation.constraints.Size(max = 255)
    private String specialty;

    private String licenseNumber;
    private String hospitalName;
    private String bio;

    public UUID getUserId() {
        return userId;
    }

    public void setUserId(UUID userId) {
        this.userId = userId;
    }

    public String getSpecialty() {
        return specialty;
    }

    public void setSpecialty(String specialty) {
        this.specialty = specialty;
    }

    public String getLicenseNumber() {
        return licenseNumber;
    }

    public void setLicenseNumber(String licenseNumber) {
        this.licenseNumber = licenseNumber;
    }

    public String getHospitalName() {
        return hospitalName;
    }

    public void setHospitalName(String hospitalName) {
        this.hospitalName = hospitalName;
    }

    public String getBio() {
        return bio;
    }

    public void setBio(String bio) {
        this.bio = bio;
    }
}
