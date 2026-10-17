package dev.smart.medication.app.medications.repository;

import dev.smart.medication.app.medications.entity.ScheduleDay;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;
import java.util.UUID;

public interface ScheduleDayRepository extends JpaRepository<ScheduleDay, UUID> {

    List<ScheduleDay> findByScheduleIdIn(Collection<UUID> scheduleIds);

    List<ScheduleDay> findByScheduleIdIn(
            Collection<UUID> scheduleIds, org.springframework.data.domain.Pageable window);
}
