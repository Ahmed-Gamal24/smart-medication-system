package dev.smart.medication.app.doctors.controller;

import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;

import org.springframework.http.ResponseEntity;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import dev.smart.medication.app.doctors.dto.CreateDoctorProfileRequest;
import dev.smart.medication.app.doctors.dto.DoctorProfileResponse;
import dev.smart.medication.app.doctors.entity.DoctorProfile;
import dev.smart.medication.app.doctors.service.DoctorProfileService;

@RestController
@RequestMapping("/doctors")
public class DoctorProfileController {

    private final DoctorProfileService doctorProfileService;

    public DoctorProfileController(DoctorProfileService doctorProfileService) {
        this.doctorProfileService = doctorProfileService;
    }

    @PostMapping
    public ResponseEntity<DoctorProfileResponse> createDoctorProfile(
            @Valid @RequestBody CreateDoctorProfileRequest request) {
        DoctorProfile doctorProfile = new DoctorProfile();
        doctorProfile.setUserId(request.getUserId());
        doctorProfile.setSpecialty(request.getSpecialty());
        doctorProfile.setLicenseNumber(request.getLicenseNumber());
        doctorProfile.setHospitalName(request.getHospitalName());
        doctorProfile.setBio(request.getBio());

        DoctorProfile saved = doctorProfileService.createDoctorProfile(doctorProfile);

        DoctorProfileResponse response = toResponse(saved);
        return ResponseEntity.created(null).body(response);
    }

    @GetMapping
    public List<DoctorProfileResponse> getAllDoctorProfiles() {
        return doctorProfileService.getAllDoctorProfiles().stream()
                .map(this::toResponse)
                .collect(Collectors.toList());
    }

    @GetMapping("/{id}")
    public DoctorProfileResponse getDoctorProfileById(@PathVariable UUID id) {
        return toResponse(doctorProfileService.getDoctorProfileById(id));
    }

    @PutMapping("/{id}")
    public DoctorProfileResponse updateDoctorProfile(@PathVariable UUID id,
            @Valid @RequestBody CreateDoctorProfileRequest request) {
        DoctorProfile doctorProfile = new DoctorProfile();
        doctorProfile.setUserId(request.getUserId());
        doctorProfile.setSpecialty(request.getSpecialty());
        doctorProfile.setLicenseNumber(request.getLicenseNumber());
        doctorProfile.setHospitalName(request.getHospitalName());
        doctorProfile.setBio(request.getBio());

        return toResponse(doctorProfileService.updateDoctorProfile(id, doctorProfile));
    }

    @DeleteMapping("/{id}")
    public void deleteDoctorProfile(@PathVariable UUID id) {
        doctorProfileService.deleteDoctorProfile(id);
    }

    private DoctorProfileResponse toResponse(DoctorProfile doctorProfile) {
        DoctorProfileResponse response = new DoctorProfileResponse();
        response.setId(doctorProfile.getId());
        response.setUserId(doctorProfile.getUserId());
        response.setSpecialty(doctorProfile.getSpecialty());
        response.setLicenseNumber(doctorProfile.getLicenseNumber());
        response.setHospitalName(doctorProfile.getHospitalName());
        response.setBio(doctorProfile.getBio());
        return response;
    }
}
