package dev.smart.medication.app.smartbox.repository;

import dev.smart.medication.app.smartbox.entity.SmartBox;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;
import java.util.UUID;

public interface SmartBoxRepository extends JpaRepository<SmartBox, UUID> {
    java.util.Optional<SmartBox> findByDeviceSerialNumber(String serial);

    List<SmartBox> findByPatientIdIn(Collection<UUID> patientIds);

    List<SmartBox> findByPatientIdIn(
            Collection<UUID> patientIds, org.springframework.data.domain.Pageable window);
}
