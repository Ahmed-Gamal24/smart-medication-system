package dev.smart.medication.app.smartbox.repository;

import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;

import dev.smart.medication.app.smartbox.entity.BoxCompartment;

public interface BoxCompartmentRepository extends JpaRepository<BoxCompartment, UUID> {

}
