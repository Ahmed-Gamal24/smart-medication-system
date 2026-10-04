package dev.smart.medication.app.patients.repository;

import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;

import dev.smart.medication.app.patients.entity.PatientProfile;

public interface PatientProfileRepository extends JpaRepository<PatientProfile, UUID> {

}
