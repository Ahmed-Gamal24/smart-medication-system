package dev.smart.medication.app.doserecords.controller;

import dev.smart.medication.app.doserecords.dto.CreateDoseRecordRequest;
import dev.smart.medication.app.doserecords.dto.DoseRecordResponse;
import dev.smart.medication.app.doserecords.entity.DoseRecord;
import dev.smart.medication.app.doserecords.service.DoseRecordService;

import jakarta.validation.Valid;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/dose-records")
public class DoseRecordController {

    private final DoseRecordService doseRecordService;

    public DoseRecordController(DoseRecordService doseRecordService) {
        this.doseRecordService = doseRecordService;
    }

    @PostMapping
    public ResponseEntity<DoseRecordResponse> createDoseRecord(
            @Valid @RequestBody CreateDoseRecordRequest request) {
        DoseRecord doseRecord = fromRequest(request);

        DoseRecord created = doseRecordService.createDoseRecord(doseRecord);
        return ResponseEntity.ok(toResponse(created));
    }

    @GetMapping
    public ResponseEntity<List<DoseRecordResponse>> getDoseRecords(
            @RequestParam(required = false) UUID patientId) {
        List<DoseRecord> records =
                patientId == null
                        ? doseRecordService.getAllDoseRecords()
                        : doseRecordService.getDoseRecordsByPatientId(patientId);

        List<DoseRecordResponse> response =
                records.stream().map(this::toResponse).collect(Collectors.toList());
        return ResponseEntity.ok(response);
    }

    @GetMapping("/{id}")
    public ResponseEntity<DoseRecordResponse> getDoseRecordById(@PathVariable UUID id) {
        return ResponseEntity.ok(toResponse(doseRecordService.getDoseRecordById(id)));
    }

    @PutMapping("/{id}")
    public ResponseEntity<DoseRecordResponse> updateDoseRecord(
            @PathVariable UUID id, @Valid @RequestBody CreateDoseRecordRequest request) {
        DoseRecord doseRecord = fromRequest(request);

        return ResponseEntity.ok(toResponse(doseRecordService.updateDoseRecord(id, doseRecord)));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> deleteDoseRecord(@PathVariable UUID id) {
        doseRecordService.deleteDoseRecord(id);
        return ResponseEntity.noContent().build();
    }

    private DoseRecordResponse toResponse(DoseRecord doseRecord) {
        DoseRecordResponse response = new DoseRecordResponse();
        response.setId(doseRecord.getId());
        response.setMedicationId(doseRecord.getMedicationId());
        response.setPatientId(doseRecord.getPatientId());
        response.setScheduleId(doseRecord.getScheduleId());
        response.setCompartmentId(doseRecord.getCompartmentId());
        response.setScheduledAt(doseRecord.getScheduledAt());
        response.setTakenAt(doseRecord.getTakenAt());
        response.setStatus(doseRecord.getStatus());
        response.setConfirmedBy(doseRecord.getConfirmedBy());
        response.setNotes(doseRecord.getNotes());
        return response;
    }

    private DoseRecord fromRequest(CreateDoseRecordRequest request) {
        DoseRecord record = new DoseRecord();
        record.setMedicationId(request.getMedicationId());
        record.setPatientId(request.getPatientId());
        record.setScheduleId(request.getScheduleId());
        record.setCompartmentId(request.getCompartmentId());
        record.setScheduledAt(request.getScheduledAt());
        record.setStatus(request.getStatus());
        boolean taken = "taken".equals(request.getStatus()) || "late".equals(request.getStatus());
        if (!taken && request.getTakenAt() != null) {
            throw new org.springframework.web.server.ResponseStatusException(
                    org.springframework.http.HttpStatus.BAD_REQUEST,
                    "Only taken or late doses may have takenAt");
        }
        record.setTakenAt(
                taken && request.getTakenAt() == null
                        ? java.time.OffsetDateTime.now()
                        : request.getTakenAt());
        record.setConfirmedBy(request.getConfirmedBy() == null ? "app" : request.getConfirmedBy());
        record.setNotes(request.getNotes());
        return record;
    }
}
