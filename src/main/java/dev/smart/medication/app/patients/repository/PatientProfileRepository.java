package dev.smart.medication.app.patients.repository;

import dev.smart.medication.app.patients.entity.PatientProfile;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;
import java.util.UUID;

public interface PatientProfileRepository extends JpaRepository<PatientProfile, UUID> {
    java.util.Optional<PatientProfile> findByUserId(UUID userId);

    List<PatientProfile> findByUserIdIn(Collection<UUID> userIds);

    List<PatientProfile> findByUserIdIn(
            Collection<UUID> userIds, org.springframework.data.domain.Pageable window);
}
