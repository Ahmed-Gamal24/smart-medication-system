package dev.smart.medication.app.doctors.service;

import java.util.List;
import java.util.UUID;

import org.springframework.stereotype.Service;

import dev.smart.medication.app.doctors.entity.DoctorProfile;
import dev.smart.medication.app.doctors.repository.DoctorProfileRepository;

@Service
public class DoctorProfileService {

    private final DoctorProfileRepository doctorProfileRepository;

    public DoctorProfileService(DoctorProfileRepository doctorProfileRepository) {
        this.doctorProfileRepository = doctorProfileRepository;
    }

    public DoctorProfile createDoctorProfile(DoctorProfile doctorProfile) {
        return doctorProfileRepository.save(doctorProfile);
    }

    public List<DoctorProfile> getAllDoctorProfiles() {
        return doctorProfileRepository.findAll();
    }

    public DoctorProfile getDoctorProfileById(UUID id) {
        return doctorProfileRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Doctor profile not found"));
    }

    public DoctorProfile updateDoctorProfile(UUID id, DoctorProfile updatedDoctorProfile) {
        DoctorProfile existing = getDoctorProfileById(id);
        existing.setUserId(updatedDoctorProfile.getUserId());
        existing.setSpecialty(updatedDoctorProfile.getSpecialty());
        existing.setLicenseNumber(updatedDoctorProfile.getLicenseNumber());
        existing.setHospitalName(updatedDoctorProfile.getHospitalName());
        existing.setBio(updatedDoctorProfile.getBio());
        return doctorProfileRepository.save(existing);
    }

    public void deleteDoctorProfile(UUID id) {
        DoctorProfile existing = getDoctorProfileById(id);
        doctorProfileRepository.delete(existing);
    }
}
