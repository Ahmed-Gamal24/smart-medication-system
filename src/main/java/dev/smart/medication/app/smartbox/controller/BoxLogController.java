package dev.smart.medication.app.smartbox.controller;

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

import dev.smart.medication.app.smartbox.dto.BoxLogResponse;
import dev.smart.medication.app.smartbox.dto.CreateBoxLogRequest;
import dev.smart.medication.app.smartbox.entity.BoxLog;
import dev.smart.medication.app.smartbox.service.BoxLogService;

@RestController
@RequestMapping("/api/box-logs")
public class BoxLogController {

    private final BoxLogService boxLogService;

    public BoxLogController(BoxLogService boxLogService) {
        this.boxLogService = boxLogService;
    }

    @PostMapping
    public ResponseEntity<BoxLogResponse> createBoxLog(@Valid @RequestBody CreateBoxLogRequest request) {
        BoxLog boxLog = new BoxLog();
        boxLog.setCompartmentId(request.getCompartmentId());
        boxLog.setEventType(normalizeEventType(request.getEventType()));
        boxLog.setTriggeredBy(normalizeTriggeredBy(request.getTriggeredBy()));
        boxLog.setEventTime(request.getEventTime() != null ? request.getEventTime() : java.time.OffsetDateTime.now());
        boxLog.setSyncedAt(request.getSyncedAt() != null ? request.getSyncedAt() : java.time.OffsetDateTime.now());

        BoxLog created = boxLogService.createBoxLog(boxLog);
        return ResponseEntity.ok(mapToResponse(created));
    }

    @GetMapping
    public ResponseEntity<List<BoxLogResponse>> getAllBoxLogs() {
        List<BoxLogResponse> response = boxLogService.getAllBoxLogs().stream()
                .map(this::mapToResponse)
                .collect(Collectors.toList());
        return ResponseEntity.ok(response);
    }

    @GetMapping("/{id}")
    public ResponseEntity<BoxLogResponse> getBoxLog(@PathVariable UUID id) {
        return ResponseEntity.ok(mapToResponse(boxLogService.getBoxLogById(id)));
    }

    @PutMapping("/{id}")
    public ResponseEntity<BoxLogResponse> updateBoxLog(@PathVariable UUID id,
            @Valid @RequestBody CreateBoxLogRequest request) {
        BoxLog boxLog = new BoxLog();
        boxLog.setCompartmentId(request.getCompartmentId());
        boxLog.setEventType(normalizeEventType(request.getEventType()));
        boxLog.setTriggeredBy(normalizeTriggeredBy(request.getTriggeredBy()));
        boxLog.setEventTime(request.getEventTime() != null ? request.getEventTime() : java.time.OffsetDateTime.now());
        boxLog.setSyncedAt(request.getSyncedAt() != null ? request.getSyncedAt() : java.time.OffsetDateTime.now());

        return ResponseEntity.ok(mapToResponse(boxLogService.updateBoxLog(id, boxLog)));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> deleteBoxLog(@PathVariable UUID id) {
        boxLogService.deleteBoxLog(id);
        return ResponseEntity.noContent().build();
    }

    private BoxLogResponse mapToResponse(BoxLog boxLog) {
        BoxLogResponse response = new BoxLogResponse();
        response.setId(boxLog.getId());
        response.setCompartmentId(boxLog.getCompartmentId());
        response.setEventType(boxLog.getEventType());
        response.setTriggeredBy(boxLog.getTriggeredBy());
        response.setEventTime(boxLog.getEventTime());
        response.setSyncedAt(boxLog.getSyncedAt());
        return response;
    }

    private String normalizeEventType(String eventType) {
        if (eventType == null) {
            return "opened";
        }

        String value = eventType.trim().toLowerCase();
        switch (value) {
            case "open":
            case "opened":
                return "opened";
            case "close":
            case "closed":
                return "closed";
            case "button_pressed":
            case "button-pressed":
            case "button pressed":
                return "button_pressed";
            case "alert":
            case "alert_triggered":
            case "alert-triggered":
                return "alert_triggered";
            default:
                return value;
        }
    }

    private String normalizeTriggeredBy(String triggeredBy) {
        if (triggeredBy == null) {
            return "app";
        }

        String value = triggeredBy.trim().toLowerCase();
        switch (value) {
            case "hardware":
                return "hardware";
            case "user":
            case "app":
            case "test":
                return "app";
            default:
                return "app";
        }
    }
}
