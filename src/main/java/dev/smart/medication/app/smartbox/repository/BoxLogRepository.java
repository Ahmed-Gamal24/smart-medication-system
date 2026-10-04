package dev.smart.medication.app.smartbox.repository;

import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;

import dev.smart.medication.app.smartbox.entity.BoxLog;

public interface BoxLogRepository extends JpaRepository<BoxLog, UUID> {

}
