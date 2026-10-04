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

import dev.smart.medication.app.medications.dto.CreateMedicationRequest;
import dev.smart.medication.app.medications.dto.MedicationResponse;
import dev.smart.medication.app.medications.entity.Medication;
import dev.smart.medication.app.medications.service.MedicationService;

@RestController
@RequestMapping("/medications")
public class MedicationController {

    private final MedicationService medicationService;

    public MedicationController(MedicationService medicationService) {
        this.medicationService = medicationService;
    }

    @PostMapping
    public ResponseEntity<MedicationResponse> createMedication(@Valid @RequestBody CreateMedicationRequest request) {
        Medication medication = new Medication();
        medication.setPrescriptionId(request.getPrescriptionId());
        medication.setDrugName(request.getDrugName());
        medication.setDosage(request.getDosage());
        medication.setUnit(request.getUnit());
        medication.setWithFood(request.isWithFood());
        medication.setMealTiming(request.getMealTiming());
        medication.setInstructions(request.getInstructions());
        medication.setTotalDays(request.getTotalDays());
        medication.setRefillReminderDays(request.getRefillReminderDays());
        medication.setActive(request.isActive());

        Medication saved = medicationService.createMedication(medication);
        return ResponseEntity.created(null).body(toResponse(saved));
    }

    @GetMapping
    public List<MedicationResponse> getAllMedications() {
        return medicationService.getAllMedications().stream()
                .map(this::toResponse)
                .collect(Collectors.toList());
    }

    @GetMapping("/{id}")
    public MedicationResponse getMedicationById(@PathVariable UUID id) {
        return toResponse(medicationService.getMedicationById(id));
    }

    @PutMapping("/{id}")
    public MedicationResponse updateMedication(@PathVariable UUID id,
            @Valid @RequestBody CreateMedicationRequest request) {
        Medication medication = new Medication();
        medication.setPrescriptionId(request.getPrescriptionId());
        medication.setDrugName(request.getDrugName());
        medication.setDosage(request.getDosage());
        medication.setUnit(request.getUnit());
        medication.setWithFood(request.isWithFood());
        medication.setMealTiming(request.getMealTiming());
        medication.setInstructions(request.getInstructions());
        medication.setTotalDays(request.getTotalDays());
        medication.setRefillReminderDays(request.getRefillReminderDays());
        medication.setActive(request.isActive());

        return toResponse(medicationService.updateMedication(id, medication));
    }

    @DeleteMapping("/{id}")
    public void deleteMedication(@PathVariable UUID id) {
        medicationService.deleteMedication(id);
    }

    private MedicationResponse toResponse(Medication medication) {
        MedicationResponse response = new MedicationResponse();
        response.setId(medication.getId());
        response.setPrescriptionId(medication.getPrescriptionId());
        response.setDrugName(medication.getDrugName());
        response.setDosage(medication.getDosage());
        response.setUnit(medication.getUnit());
        response.setWithFood(medication.isWithFood());
        response.setMealTiming(medication.getMealTiming());
        response.setInstructions(medication.getInstructions());
        response.setTotalDays(medication.getTotalDays());
        response.setRefillReminderDays(medication.getRefillReminderDays());
        response.setActive(medication.isActive());
        return response;
    }
}
