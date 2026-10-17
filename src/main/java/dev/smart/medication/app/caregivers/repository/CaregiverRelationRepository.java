package dev.smart.medication.app.caregivers.repository;

import dev.smart.medication.app.caregivers.entity.CaregiverRelation;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface CaregiverRelationRepository extends JpaRepository<CaregiverRelation, UUID> {

    List<CaregiverRelation> findByCaregiverUserIdAndStatus(UUID caregiverUserId, String status);

    List<CaregiverRelation> findByCaregiverUserIdAndStatus(
            UUID caregiverUserId, String status, org.springframework.data.domain.Pageable window);

    List<CaregiverRelation> findByCaregiverUserIdOrPatientUserId(
            UUID caregiverUserId, UUID patientUserId);

    List<CaregiverRelation> findByCaregiverUserIdOrPatientUserId(
            UUID caregiverUserId,
            UUID patientUserId,
            org.springframework.data.domain.Pageable window);

    boolean existsByCaregiverUserIdAndPatientUserIdAndStatus(
            UUID caregiverUserId, UUID patientUserId, String status);
}
