package dev.smart.medication.app.userdevices.controller;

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
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import dev.smart.medication.app.userdevices.dto.CreateUserDeviceRequest;
import dev.smart.medication.app.userdevices.dto.UserDeviceResponse;
import dev.smart.medication.app.userdevices.entity.UserDevice;
import dev.smart.medication.app.userdevices.service.UserDeviceService;

@RestController
@RequestMapping("/api/user-devices")
public class UserDeviceController {

    private final UserDeviceService userDeviceService;

    public UserDeviceController(UserDeviceService userDeviceService) {
        this.userDeviceService = userDeviceService;
    }

    @PostMapping
    public ResponseEntity<UserDeviceResponse> createUserDevice(@Valid @RequestBody CreateUserDeviceRequest request) {
        UserDevice userDevice = new UserDevice();
        userDevice.setUserId(request.getUserId());
        userDevice.setFcmToken(request.getFcmToken());
        userDevice.setDeviceType(request.getDeviceType());
        userDevice.setDeviceName(request.getDeviceName());
        userDevice.setActive(request.isActive());
        userDevice.setLastUsedAt(request.getLastUsedAt());

        UserDevice created = userDeviceService.createUserDevice(userDevice);
        return ResponseEntity.ok(toResponse(created));
    }

    @GetMapping
    public ResponseEntity<List<UserDeviceResponse>> getUserDevices(@RequestParam(required = false) UUID userId) {
        List<UserDevice> devices = userId == null
                ? userDeviceService.getAllUserDevices()
                : userDeviceService.getUserDevicesByUserId(userId);

        List<UserDeviceResponse> response = devices.stream()
                .map(this::toResponse)
                .collect(Collectors.toList());
        return ResponseEntity.ok(response);
    }

    @GetMapping("/{id}")
    public ResponseEntity<UserDeviceResponse> getUserDeviceById(@PathVariable UUID id) {
        return ResponseEntity.ok(toResponse(userDeviceService.getUserDeviceById(id)));
    }

    @PutMapping("/{id}")
    public ResponseEntity<UserDeviceResponse> updateUserDevice(@PathVariable UUID id,
            @Valid @RequestBody CreateUserDeviceRequest request) {
        UserDevice userDevice = new UserDevice();
        userDevice.setUserId(request.getUserId());
        userDevice.setFcmToken(request.getFcmToken());
        userDevice.setDeviceType(request.getDeviceType());
        userDevice.setDeviceName(request.getDeviceName());
        userDevice.setActive(request.isActive());
        userDevice.setLastUsedAt(request.getLastUsedAt());

        return ResponseEntity.ok(toResponse(userDeviceService.updateUserDevice(id, userDevice)));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> deleteUserDevice(@PathVariable UUID id) {
        userDeviceService.deleteUserDevice(id);
        return ResponseEntity.noContent().build();
    }

    private UserDeviceResponse toResponse(UserDevice userDevice) {
        UserDeviceResponse response = new UserDeviceResponse();
        response.setId(userDevice.getId());
        response.setUserId(userDevice.getUserId());
        response.setFcmToken(userDevice.getFcmToken());
        response.setDeviceType(userDevice.getDeviceType());
        response.setDeviceName(userDevice.getDeviceName());
        response.setActive(userDevice.isActive());
        response.setCreatedAt(userDevice.getCreatedAt());
        response.setLastUsedAt(userDevice.getLastUsedAt());
        return response;
    }
}
