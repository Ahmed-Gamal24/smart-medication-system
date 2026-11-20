package dev.smart.medication.app.doctors.controller;

import dev.smart.medication.app.auth.security.CurrentUser;
import dev.smart.medication.app.doctors.dto.CreateDoctorProfileRequest;
import dev.smart.medication.app.doctors.dto.DoctorProfileResponse;
import dev.smart.medication.app.doctors.entity.DoctorProfile;
import dev.smart.medication.app.doctors.service.DoctorProfileService;

import jakarta.validation.Valid;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/doctors")
public class DoctorProfileController {

    private final DoctorProfileService doctorProfileService;
    private final CurrentUser current;

    public DoctorProfileController(DoctorProfileService doctorProfileService, CurrentUser current) {
        this.doctorProfileService = doctorProfileService;
        this.current = current;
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
    public DoctorProfileResponse updateDoctorProfile(
            @PathVariable UUID id, @Valid @RequestBody CreateDoctorProfileRequest request) {
        DoctorProfile doctorProfile = new DoctorProfile();
        doctorProfile.setUserId(request.getUserId());
        doctorProfile.setSpecialty(request.getSpecialty());
        doctorProfile.setLicenseNumber(request.getLicenseNumber());
        doctorProfile.setHospitalName(request.getHospitalName());
        doctorProfile.setBio(request.getBio());

        return toResponse(doctorProfileService.updateDoctorProfile(id, doctorProfile));
    }

    private DoctorProfileResponse toResponse(DoctorProfile doctorProfile) {
        DoctorProfileResponse response = new DoctorProfileResponse();
        response.setId(doctorProfile.getId());
        response.setUserId(doctorProfile.getUserId());
        response.setSpecialty(doctorProfile.getSpecialty());
        if (current.hasRole("admin") || current.id().equals(doctorProfile.getUserId()))
            response.setLicenseNumber(doctorProfile.getLicenseNumber());
        response.setHospitalName(doctorProfile.getHospitalName());
        response.setBio(doctorProfile.getBio());
        return response;
    }
}
