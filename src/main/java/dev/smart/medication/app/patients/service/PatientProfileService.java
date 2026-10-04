package dev.smart.medication.app.patients.service;

import java.util.List;
import java.util.UUID;

import org.springframework.stereotype.Service;

import dev.smart.medication.app.patients.entity.PatientProfile;
import dev.smart.medication.app.patients.repository.PatientProfileRepository;

@Service
public class PatientProfileService {

    private final PatientProfileRepository patientProfileRepository;

    public PatientProfileService(PatientProfileRepository patientProfileRepository) {
        this.patientProfileRepository = patientProfileRepository;
    }

    public PatientProfile createPatientProfile(PatientProfile patientProfile) {
        return patientProfileRepository.save(patientProfile);
    }

    public List<PatientProfile> getAllPatientProfiles() {
        return patientProfileRepository.findAll();
    }

    public PatientProfile getPatientProfileById(UUID id) {
        return patientProfileRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Patient profile not found"));
    }

    public PatientProfile updatePatientProfile(UUID id, PatientProfile updatedPatientProfile) {
        PatientProfile existing = getPatientProfileById(id);
        existing.setUserId(updatedPatientProfile.getUserId());
        existing.setDateOfBirth(updatedPatientProfile.getDateOfBirth());
        existing.setGender(updatedPatientProfile.getGender());
        existing.setBloodType(updatedPatientProfile.getBloodType());
        existing.setMedicalHistory(updatedPatientProfile.getMedicalHistory());
        existing.setEmergencyContactName(updatedPatientProfile.getEmergencyContactName());
        existing.setEmergencyContactPhone(updatedPatientProfile.getEmergencyContactPhone());
        existing.setTimezone(updatedPatientProfile.getTimezone());
        return patientProfileRepository.save(existing);
    }

    public void deletePatientProfile(UUID id) {
        PatientProfile existing = getPatientProfileById(id);
        patientProfileRepository.delete(existing);
    }
}
