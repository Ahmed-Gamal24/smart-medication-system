package dev.smart.medication.app.patients.controller;

import dev.smart.medication.app.patients.dto.CreatePatientProfileRequest;
import dev.smart.medication.app.patients.dto.PatientProfileResponse;
import dev.smart.medication.app.patients.entity.PatientProfile;
import dev.smart.medication.app.patients.service.PatientProfileService;

import jakarta.validation.Valid;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/patients")
public class PatientProfileController {

    private final PatientProfileService patientProfileService;

    public PatientProfileController(PatientProfileService patientProfileService) {
        this.patientProfileService = patientProfileService;
    }

    @PostMapping
    public ResponseEntity<PatientProfileResponse> createPatientProfile(
            @Valid @RequestBody CreatePatientProfileRequest request) {
        PatientProfile patientProfile = new PatientProfile();
        patientProfile.setUserId(request.getUserId());
        patientProfile.setDateOfBirth(request.getDateOfBirth());
        patientProfile.setGender(request.getGender());
        patientProfile.setBloodType(request.getBloodType());
        patientProfile.setMedicalHistory(request.getMedicalHistory());
        patientProfile.setEmergencyContactName(request.getEmergencyContactName());
        patientProfile.setEmergencyContactPhone(request.getEmergencyContactPhone());
        patientProfile.setTimezone(request.getTimezone());

        PatientProfile saved = patientProfileService.createPatientProfile(patientProfile);
        return ResponseEntity.created(null).body(toResponse(saved));
    }

    @GetMapping
    public List<PatientProfileResponse> getAllPatientProfiles() {
        return patientProfileService.getAllPatientProfiles().stream()
                .map(this::toResponse)
                .collect(Collectors.toList());
    }

    @GetMapping("/by-user/{userId}")
    public PatientProfileResponse byUser(@PathVariable UUID userId) {
        return toResponse(patientProfileService.getByUserId(userId));
    }

    @GetMapping("/{id}")
    public PatientProfileResponse getPatientProfileById(@PathVariable UUID id) {
        return toResponse(patientProfileService.getPatientProfileById(id));
    }

    @PutMapping("/{id}")
    public PatientProfileResponse updatePatientProfile(
            @PathVariable UUID id, @Valid @RequestBody CreatePatientProfileRequest request) {
        PatientProfile patientProfile = new PatientProfile();
        patientProfile.setUserId(request.getUserId());
        patientProfile.setDateOfBirth(request.getDateOfBirth());
        patientProfile.setGender(request.getGender());
        patientProfile.setBloodType(request.getBloodType());
        patientProfile.setMedicalHistory(request.getMedicalHistory());
        patientProfile.setEmergencyContactName(request.getEmergencyContactName());
        patientProfile.setEmergencyContactPhone(request.getEmergencyContactPhone());
        patientProfile.setTimezone(request.getTimezone());

        return toResponse(patientProfileService.updatePatientProfile(id, patientProfile));
    }

    @DeleteMapping("/{id}")
    public void deletePatientProfile(@PathVariable UUID id) {
        patientProfileService.deletePatientProfile(id);
    }

    private PatientProfileResponse toResponse(PatientProfile patientProfile) {
        PatientProfileResponse response = new PatientProfileResponse();
        response.setId(patientProfile.getId());
        response.setUserId(patientProfile.getUserId());
        response.setDateOfBirth(patientProfile.getDateOfBirth());
        response.setGender(patientProfile.getGender());
        response.setBloodType(patientProfile.getBloodType());
        response.setMedicalHistory(patientProfile.getMedicalHistory());
        response.setEmergencyContactName(patientProfile.getEmergencyContactName());
        response.setEmergencyContactPhone(patientProfile.getEmergencyContactPhone());
        response.setTimezone(patientProfile.getTimezone());
        return response;
    }
}
