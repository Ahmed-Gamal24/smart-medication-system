package dev.smart.medication.app.medications.service;

import java.util.List;
import java.util.UUID;

import org.springframework.stereotype.Service;

import dev.smart.medication.app.medications.entity.ScheduleDay;
import dev.smart.medication.app.medications.repository.ScheduleDayRepository;

@Service
public class ScheduleDayService {

    private final ScheduleDayRepository scheduleDayRepository;

    public ScheduleDayService(ScheduleDayRepository scheduleDayRepository) {
        this.scheduleDayRepository = scheduleDayRepository;
    }

    public ScheduleDay createScheduleDay(ScheduleDay scheduleDay) {
        return scheduleDayRepository.save(scheduleDay);
    }

    public List<ScheduleDay> getAllScheduleDays() {
        return scheduleDayRepository.findAll();
    }

    public ScheduleDay getScheduleDayById(UUID id) {
        return scheduleDayRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Schedule day not found"));
    }

    public ScheduleDay updateScheduleDay(UUID id, ScheduleDay updatedScheduleDay) {
        ScheduleDay existing = getScheduleDayById(id);
        existing.setScheduleId(updatedScheduleDay.getScheduleId());
        existing.setDayOfWeek(updatedScheduleDay.getDayOfWeek());
        return scheduleDayRepository.save(existing);
    }

    public void deleteScheduleDay(UUID id) {
        ScheduleDay existing = getScheduleDayById(id);
        scheduleDayRepository.delete(existing);
    }
}
