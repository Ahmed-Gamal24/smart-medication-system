package dev.smart.medication.app.medications.controller;

import java.sql.Time;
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

import dev.smart.medication.app.medications.dto.CreateMedicationScheduleRequest;
import dev.smart.medication.app.medications.dto.MedicationScheduleResponse;
import dev.smart.medication.app.medications.entity.MedicationSchedule;
import dev.smart.medication.app.medications.service.MedicationScheduleService;

@RestController
@RequestMapping("/medication-schedules")
public class MedicationScheduleController {

    private final MedicationScheduleService medicationScheduleService;

    public MedicationScheduleController(MedicationScheduleService medicationScheduleService) {
        this.medicationScheduleService = medicationScheduleService;
    }

    @PostMapping
    public ResponseEntity<MedicationScheduleResponse> createMedicationSchedule(
            @Valid @RequestBody CreateMedicationScheduleRequest request) {
        MedicationSchedule schedule = new MedicationSchedule();
        schedule.setMedicationId(request.getMedicationId());
        schedule.setScheduledTime(Time.valueOf(request.getScheduledTime()));
        schedule.setFrequency(request.getFrequency());
        schedule.setActive(request.isActive());

        MedicationSchedule saved = medicationScheduleService.createMedicationSchedule(schedule);
        return ResponseEntity.created(null).body(toResponse(saved));
    }

    @GetMapping
    public List<MedicationScheduleResponse> getAllMedicationSchedules() {
        return medicationScheduleService.getAllMedicationSchedules().stream()
                .map(this::toResponse)
                .collect(Collectors.toList());
    }

    @GetMapping("/{id}")
    public MedicationScheduleResponse getMedicationScheduleById(@PathVariable UUID id) {
        return toResponse(medicationScheduleService.getMedicationScheduleById(id));
    }

    @PutMapping("/{id}")
    public MedicationScheduleResponse updateMedicationSchedule(@PathVariable UUID id,
            @Valid @RequestBody CreateMedicationScheduleRequest request) {
        MedicationSchedule schedule = new MedicationSchedule();
        schedule.setMedicationId(request.getMedicationId());
        schedule.setScheduledTime(Time.valueOf(request.getScheduledTime()));
        schedule.setFrequency(request.getFrequency());
        schedule.setActive(request.isActive());

        return toResponse(medicationScheduleService.updateMedicationSchedule(id, schedule));
    }

    @DeleteMapping("/{id}")
    public void deleteMedicationSchedule(@PathVariable UUID id) {
        medicationScheduleService.deleteMedicationSchedule(id);
    }

    private MedicationScheduleResponse toResponse(MedicationSchedule schedule) {
        MedicationScheduleResponse response = new MedicationScheduleResponse();
        response.setId(schedule.getId());
        response.setMedicationId(schedule.getMedicationId());
        response.setScheduledTime(schedule.getScheduledTime());
        response.setFrequency(schedule.getFrequency());
        response.setActive(schedule.isActive());
        return response;
    }
}
