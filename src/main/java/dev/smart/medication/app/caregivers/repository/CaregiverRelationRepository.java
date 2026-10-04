package dev.smart.medication.app.caregivers.repository;

import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;

import dev.smart.medication.app.caregivers.entity.CaregiverRelation;

public interface CaregiverRelationRepository extends JpaRepository<CaregiverRelation, UUID> {

}
