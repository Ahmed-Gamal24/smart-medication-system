package dev.smart.medication.app.prescriptions.repository;

import dev.smart.medication.app.prescriptions.entity.Prescription;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;
import java.util.UUID;

public interface PrescriptionRepository extends JpaRepository<Prescription, UUID> {

    List<Prescription> findByDoctorId(UUID doctorId);

    List<Prescription> findByDoctorId(
            UUID doctorId, org.springframework.data.domain.Pageable window);

    List<Prescription> findByPatientIdIn(Collection<UUID> patientIds);

    List<Prescription> findByPatientIdIn(
            Collection<UUID> patientIds, org.springframework.data.domain.Pageable window);
}
