package dev.smart.medication.app.smartbox.repository;

import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;

import dev.smart.medication.app.smartbox.entity.SmartBox;

public interface SmartBoxRepository extends JpaRepository<SmartBox, UUID> {

}
