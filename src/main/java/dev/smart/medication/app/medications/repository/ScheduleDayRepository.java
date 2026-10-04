package dev.smart.medication.app.medications.repository;

import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;

import dev.smart.medication.app.medications.entity.ScheduleDay;

public interface ScheduleDayRepository extends JpaRepository<ScheduleDay, UUID> {

}
