package dev.smart.medication.app.doctors.service;

import dev.smart.medication.app.auth.security.AccessPolicy;
import dev.smart.medication.app.auth.security.CurrentUser;
import dev.smart.medication.app.doctors.entity.DoctorProfile;
import dev.smart.medication.app.doctors.repository.DoctorProfileRepository;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.UUID;

@Service
@Transactional
public class DoctorProfileService {

    private final CurrentUser current;

    private final DoctorProfileRepository doctorProfileRepository;

    public DoctorProfileService(
            DoctorProfileRepository doctorProfileRepository, CurrentUser current) {
        this.current = current;
        this.doctorProfileRepository = doctorProfileRepository;
    }

    public List<DoctorProfile> getAllDoctorProfiles() {
        return doctorProfileRepository.findVisible(
                current.id(),
                current.hasRole("admin"),
                dev.smart.medication.app.common.ListWindow.request());
    }

    public DoctorProfile getDoctorProfileById(UUID id) {
        DoctorProfile value =
                doctorProfileRepository.findApprovedById(id).orElseThrow(AccessPolicy::notFound);
        CurrentUser.require(
                doctorProfileRepository.visibleTo(id, current.id(), current.hasRole("admin")));
        return value;
    }

    public DoctorProfile updateDoctorProfile(UUID id, DoctorProfile updatedDoctorProfile) {
        DoctorProfile existing = getDoctorProfileById(id);
        current.requireRole("doctor");
        current.requireSelf(existing.getUserId());
        AccessPolicy.sameOwner(existing.getUserId(), updatedDoctorProfile.getUserId());
        existing.setUserId(updatedDoctorProfile.getUserId());
        if ((updatedDoctorProfile.getSpecialty() != null
                        && !java.util.Objects.equals(
                                existing.getSpecialty(), updatedDoctorProfile.getSpecialty()))
                || (updatedDoctorProfile.getLicenseNumber() != null
                        && !java.util.Objects.equals(
                                existing.getLicenseNumber(),
                                updatedDoctorProfile.getLicenseNumber()))) {
            throw new org.springframework.web.server.ResponseStatusException(
                    org.springframework.http.HttpStatus.CONFLICT,
                    "Professional credentials require administrative review");
        }
        existing.setHospitalName(updatedDoctorProfile.getHospitalName());
        existing.setBio(updatedDoctorProfile.getBio());
        return doctorProfileRepository.save(existing);
    }
}
