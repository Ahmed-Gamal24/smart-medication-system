package dev.smart.medication.app.patients.service;

import dev.smart.medication.app.auth.security.AccessPolicy;
import dev.smart.medication.app.patients.entity.PatientProfile;
import dev.smart.medication.app.patients.repository.PatientProfileRepository;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.UUID;

@Service
@Transactional
public class PatientProfileService {

    private final AccessPolicy access;

    private final PatientProfileRepository patientProfileRepository;

    public PatientProfileService(
            PatientProfileRepository patientProfileRepository, AccessPolicy access) {
        this.access = access;
        this.patientProfileRepository = patientProfileRepository;
    }

    public PatientProfile createPatientProfile(PatientProfile patientProfile) {
        access.requirePatientWrite(patientProfile.getUserId());
        access.requireUserRole(patientProfile.getUserId(), "patient");
        java.time.ZoneId.of(patientProfile.getTimezone());
        if (!"Africa/Cairo".equals(patientProfile.getTimezone()))
            patientProfile.setTimezoneChangedAt(java.time.OffsetDateTime.now());
        return patientProfileRepository.save(patientProfile);
    }

    public PatientProfile getByUserId(UUID userId) {
        access.requirePatientRead(userId);
        return patientProfileRepository.findByUserId(userId).orElseThrow(AccessPolicy::notFound);
    }

    public List<PatientProfile> getAllPatientProfiles() {
        return patientProfileRepository.findByUserIdIn(
                access.readablePatientIds(), dev.smart.medication.app.common.ListWindow.request());
    }

    public PatientProfile getPatientProfileById(UUID id) {
        PatientProfile value =
                patientProfileRepository.findById(id).orElseThrow(AccessPolicy::notFound);
        access.requirePatientRead(value.getUserId());
        return value;
    }

    public PatientProfile updatePatientProfile(UUID id, PatientProfile updatedPatientProfile) {
        PatientProfile existing = getPatientProfileById(id);
        access.requirePatientWrite(existing.getUserId());
        AccessPolicy.sameOwner(existing.getUserId(), updatedPatientProfile.getUserId());
        existing.setUserId(updatedPatientProfile.getUserId());
        existing.setDateOfBirth(updatedPatientProfile.getDateOfBirth());
        existing.setGender(updatedPatientProfile.getGender());
        existing.setBloodType(updatedPatientProfile.getBloodType());
        existing.setMedicalHistory(updatedPatientProfile.getMedicalHistory());
        existing.setEmergencyContactName(updatedPatientProfile.getEmergencyContactName());
        existing.setEmergencyContactPhone(updatedPatientProfile.getEmergencyContactPhone());
        java.time.ZoneId.of(updatedPatientProfile.getTimezone());
        if (!existing.getTimezone().equals(updatedPatientProfile.getTimezone()))
            existing.setTimezoneChangedAt(java.time.OffsetDateTime.now());
        existing.setTimezone(updatedPatientProfile.getTimezone());
        return patientProfileRepository.save(existing);
    }

    public void deletePatientProfile(UUID id) {
        PatientProfile existing = getPatientProfileById(id);
        access.requirePatientWrite(existing.getUserId());
        patientProfileRepository.delete(existing);
    }
}
