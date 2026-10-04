package dev.smart.medication.app.doctors.repository;

import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;

import dev.smart.medication.app.doctors.entity.DoctorProfile;

public interface DoctorProfileRepository extends JpaRepository<DoctorProfile, UUID> {

}
