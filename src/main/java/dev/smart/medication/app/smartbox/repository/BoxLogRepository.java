package dev.smart.medication.app.smartbox.repository;

import dev.smart.medication.app.smartbox.entity.BoxLog;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;
import java.util.UUID;

public interface BoxLogRepository extends JpaRepository<BoxLog, UUID> {

    List<BoxLog> findByCompartmentIdIn(Collection<UUID> compartmentIds);

    List<BoxLog> findByCompartmentIdIn(
            Collection<UUID> compartmentIds, org.springframework.data.domain.Pageable window);
}
