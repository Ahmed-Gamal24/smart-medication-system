package dev.smart.medication.app.prescriptions.controller;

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

import dev.smart.medication.app.prescriptions.dto.CreatePrescriptionRequest;
import dev.smart.medication.app.prescriptions.dto.PrescriptionResponse;
import dev.smart.medication.app.prescriptions.entity.Prescription;
import dev.smart.medication.app.prescriptions.service.PrescriptionService;

@RestController
@RequestMapping("/prescriptions")
public class PrescriptionController {

    private final PrescriptionService prescriptionService;

    public PrescriptionController(PrescriptionService prescriptionService) {
        this.prescriptionService = prescriptionService;
    }

    @PostMapping
    public ResponseEntity<PrescriptionResponse> createPrescription(
            @Valid @RequestBody CreatePrescriptionRequest request) {
        Prescription prescription = new Prescription();
        prescription.setDoctorId(request.getDoctorId());
        prescription.setPatientId(request.getPatientId());
        prescription.setDiagnosis(request.getDiagnosis());
        prescription.setNotes(request.getNotes());
        prescription.setStartDate(request.getStartDate());
        prescription.setEndDate(request.getEndDate());
        prescription.setStatus(request.getStatus());

        Prescription saved = prescriptionService.createPrescription(prescription);
        return ResponseEntity.created(null).body(toResponse(saved));
    }

    @GetMapping
    public List<PrescriptionResponse> getAllPrescriptions() {
        return prescriptionService.getAllPrescriptions().stream()
                .map(this::toResponse)
                .collect(Collectors.toList());
    }

    @GetMapping("/{id}")
    public PrescriptionResponse getPrescriptionById(@PathVariable UUID id) {
        return toResponse(prescriptionService.getPrescriptionById(id));
    }

    @PutMapping("/{id}")
    public PrescriptionResponse updatePrescription(@PathVariable UUID id,
            @Valid @RequestBody CreatePrescriptionRequest request) {
        Prescription prescription = new Prescription();
        prescription.setDoctorId(request.getDoctorId());
        prescription.setPatientId(request.getPatientId());
        prescription.setDiagnosis(request.getDiagnosis());
        prescription.setNotes(request.getNotes());
        prescription.setStartDate(request.getStartDate());
        prescription.setEndDate(request.getEndDate());
        prescription.setStatus(request.getStatus());

        return toResponse(prescriptionService.updatePrescription(id, prescription));
    }

    @DeleteMapping("/{id}")
    public void deletePrescription(@PathVariable UUID id) {
        prescriptionService.deletePrescription(id);
    }

    private PrescriptionResponse toResponse(Prescription prescription) {
        PrescriptionResponse response = new PrescriptionResponse();
        response.setId(prescription.getId());
        response.setDoctorId(prescription.getDoctorId());
        response.setPatientId(prescription.getPatientId());
        response.setDiagnosis(prescription.getDiagnosis());
        response.setNotes(prescription.getNotes());
        response.setStartDate(prescription.getStartDate());
        response.setEndDate(prescription.getEndDate());
        response.setStatus(prescription.getStatus());
        response.setCreatedAt(prescription.getCreatedAt());
        return response;
    }
}
