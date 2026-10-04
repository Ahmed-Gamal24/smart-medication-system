package dev.smart.medication.app.medications.controller;

import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;

import org.springframework.http.ResponseEntity;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import dev.smart.medication.app.medications.dto.CreateScheduleDayRequest;
import dev.smart.medication.app.medications.dto.ScheduleDayResponse;
import dev.smart.medication.app.medications.entity.ScheduleDay;
import dev.smart.medication.app.medications.service.ScheduleDayService;

@RestController
@RequestMapping("/schedule-days")
public class ScheduleDayController {

    private final ScheduleDayService scheduleDayService;

    public ScheduleDayController(ScheduleDayService scheduleDayService) {
        this.scheduleDayService = scheduleDayService;
    }

    @PostMapping
    public ResponseEntity<ScheduleDayResponse> createScheduleDay(@Valid @RequestBody CreateScheduleDayRequest request) {
        ScheduleDay scheduleDay = new ScheduleDay();
        scheduleDay.setScheduleId(request.getScheduleId());
        scheduleDay.setDayOfWeek(request.getDayOfWeek());

        ScheduleDay saved = scheduleDayService.createScheduleDay(scheduleDay);
        return ResponseEntity.created(null).body(toResponse(saved));
    }

    @GetMapping
    public List<ScheduleDayResponse> getAllScheduleDays() {
        return scheduleDayService.getAllScheduleDays().stream()
                .map(this::toResponse)
                .collect(Collectors.toList());
    }

    @GetMapping("/{id}")
    public ScheduleDayResponse getScheduleDayById(@PathVariable UUID id) {
        return toResponse(scheduleDayService.getScheduleDayById(id));
    }

    @PutMapping("/{id}")
    public ScheduleDayResponse updateScheduleDay(@PathVariable UUID id,
            @Valid @RequestBody CreateScheduleDayRequest request) {
        ScheduleDay scheduleDay = new ScheduleDay();
        scheduleDay.setScheduleId(request.getScheduleId());
        scheduleDay.setDayOfWeek(request.getDayOfWeek());

        return toResponse(scheduleDayService.updateScheduleDay(id, scheduleDay));
    }

    @DeleteMapping("/{id}")
    public void deleteScheduleDay(@PathVariable UUID id) {
        scheduleDayService.deleteScheduleDay(id);
    }

    private ScheduleDayResponse toResponse(ScheduleDay scheduleDay) {
        ScheduleDayResponse response = new ScheduleDayResponse();
        response.setId(scheduleDay.getId());
        response.setScheduleId(scheduleDay.getScheduleId());
        response.setDayOfWeek(scheduleDay.getDayOfWeek());
        return response;
    }
}
