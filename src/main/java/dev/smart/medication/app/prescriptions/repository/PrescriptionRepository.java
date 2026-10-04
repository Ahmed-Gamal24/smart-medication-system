package dev.smart.medication.app.prescriptions.repository;

import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;

import dev.smart.medication.app.prescriptions.entity.Prescription;

public interface PrescriptionRepository extends JpaRepository<Prescription, UUID> {

}
