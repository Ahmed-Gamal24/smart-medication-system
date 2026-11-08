package dev.smart.medication.app.smartbox.repository;

import dev.smart.medication.app.smartbox.entity.BoxCompartment;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;
import java.util.UUID;

public interface BoxCompartmentRepository extends JpaRepository<BoxCompartment, UUID> {

    List<BoxCompartment> findByBoxIdIn(Collection<UUID> boxIds);

    List<BoxCompartment> findByBoxIdIn(
            Collection<UUID> boxIds, org.springframework.data.domain.Pageable window);
}
