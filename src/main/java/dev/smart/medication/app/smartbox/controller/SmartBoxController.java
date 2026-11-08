package dev.smart.medication.app.smartbox.controller;

import dev.smart.medication.app.smartbox.dto.CreateSmartBoxRequest;
import dev.smart.medication.app.smartbox.dto.SmartBoxResponse;
import dev.smart.medication.app.smartbox.entity.SmartBox;
import dev.smart.medication.app.smartbox.service.SmartBoxService;

import jakarta.validation.Valid;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/smart-boxes")
public class SmartBoxController {

    private final SmartBoxService smartBoxService;

    public SmartBoxController(SmartBoxService smartBoxService) {
        this.smartBoxService = smartBoxService;
    }

    @PostMapping
    public ResponseEntity<SmartBoxResponse> createSmartBox(
            @Valid @RequestBody CreateSmartBoxRequest request) {
        SmartBox smartBox = new SmartBox();
        smartBox.setPatientId(request.getPatientId());
        smartBox.setDeviceSerialNumber(request.getDeviceSerialNumber());
        smartBox.setDeviceName(request.getDeviceName());
        smartBox.setFirmwareVersion(request.getFirmwareVersion());
        smartBox.setWifiSsid(request.getWifiSsid());
        smartBox.setOnline(request.isOnline());
        smartBox.setLastSeenAt(request.getLastSeenAt());
        if (request.getRegisteredAt() != null) {
            smartBox.setRegisteredAt(request.getRegisteredAt());
        } else {
            smartBox.setRegisteredAt(java.time.OffsetDateTime.now());
        }

        SmartBox created = smartBoxService.createSmartBox(smartBox);
        SmartBoxResponse response = mapToResponse(created);
        return ResponseEntity.ok(response);
    }

    @GetMapping
    public ResponseEntity<List<SmartBoxResponse>> getAllSmartBoxes() {
        List<SmartBoxResponse> response =
                smartBoxService.getAllSmartBoxes().stream()
                        .map(this::mapToResponse)
                        .collect(Collectors.toList());
        return ResponseEntity.ok(response);
    }

    @GetMapping("/{id}")
    public ResponseEntity<SmartBoxResponse> getSmartBox(@PathVariable UUID id) {
        return ResponseEntity.ok(mapToResponse(smartBoxService.getSmartBoxById(id)));
    }

    @PutMapping("/{id}")
    public ResponseEntity<SmartBoxResponse> updateSmartBox(
            @PathVariable UUID id, @Valid @RequestBody CreateSmartBoxRequest request) {
        SmartBox smartBox = new SmartBox();
        smartBox.setPatientId(request.getPatientId());
        smartBox.setDeviceSerialNumber(request.getDeviceSerialNumber());
        smartBox.setDeviceName(request.getDeviceName());
        smartBox.setFirmwareVersion(request.getFirmwareVersion());
        smartBox.setWifiSsid(request.getWifiSsid());
        smartBox.setOnline(request.isOnline());
        smartBox.setLastSeenAt(request.getLastSeenAt());
        if (request.getRegisteredAt() != null) {
            smartBox.setRegisteredAt(request.getRegisteredAt());
        }

        return ResponseEntity.ok(mapToResponse(smartBoxService.updateSmartBox(id, smartBox)));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> deleteSmartBox(@PathVariable UUID id) {
        smartBoxService.deleteSmartBox(id);
        return ResponseEntity.noContent().build();
    }

    private SmartBoxResponse mapToResponse(SmartBox smartBox) {
        SmartBoxResponse response = new SmartBoxResponse();
        response.setId(smartBox.getId());
        response.setPatientId(smartBox.getPatientId());
        response.setDeviceSerialNumber(smartBox.getDeviceSerialNumber());
        response.setDeviceName(smartBox.getDeviceName());
        response.setFirmwareVersion(smartBox.getFirmwareVersion());
        response.setWifiSsid(smartBox.getWifiSsid());
        response.setPaired(smartBox.isPaired());
        response.setOnline(
                smartBox.isPaired()
                        && smartBox.isOnline()
                        && smartBox.getLastSeenAt() != null
                        && smartBox.getLastSeenAt()
                                .isAfter(
                                        java.time.OffsetDateTime.now(java.time.ZoneOffset.UTC)
                                                .minusSeconds(90)));
        response.setLastSeenAt(smartBox.getLastSeenAt());
        response.setRegisteredAt(smartBox.getRegisteredAt());
        return response;
    }
}
