package dev.smart.medication.app.medications.service;

import dev.smart.medication.app.auth.security.AccessPolicy;
import dev.smart.medication.app.medications.entity.ScheduleDay;
import dev.smart.medication.app.medications.repository.ScheduleDayRepository;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.UUID;

@Service
@Transactional
public class ScheduleDayService {

    private final AccessPolicy access;

    private final ScheduleDayRepository scheduleDayRepository;

    public ScheduleDayService(ScheduleDayRepository scheduleDayRepository, AccessPolicy access) {
        this.access = access;
        this.scheduleDayRepository = scheduleDayRepository;
    }

    public ScheduleDay createScheduleDay(ScheduleDay scheduleDay) {
        access.requireScheduleWrite(scheduleDay.getScheduleId());
        return scheduleDayRepository.save(scheduleDay);
    }

    public List<ScheduleDay> getAllScheduleDays() {
        return scheduleDayRepository.findByScheduleIdIn(
                access.readableScheduleIds(), dev.smart.medication.app.common.ListWindow.request());
    }

    public ScheduleDay getScheduleDayById(UUID id) {
        ScheduleDay value = scheduleDayRepository.findById(id).orElseThrow(AccessPolicy::notFound);
        access.requireScheduleRead(value.getScheduleId());
        return value;
    }

    public ScheduleDay updateScheduleDay(UUID id, ScheduleDay updatedScheduleDay) {
        ScheduleDay existing = getScheduleDayById(id);
        access.requireScheduleWrite(existing.getScheduleId());
        AccessPolicy.sameOwner(existing.getScheduleId(), updatedScheduleDay.getScheduleId());
        existing.setScheduleId(updatedScheduleDay.getScheduleId());
        existing.setDayOfWeek(updatedScheduleDay.getDayOfWeek());
        return scheduleDayRepository.save(existing);
    }

    public void deleteScheduleDay(UUID id) {
        ScheduleDay existing = getScheduleDayById(id);
        access.requireScheduleWrite(existing.getScheduleId());
        scheduleDayRepository.delete(existing);
    }
}
