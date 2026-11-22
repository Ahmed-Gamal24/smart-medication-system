package dev.smart.medication.app.push;

import jakarta.validation.Valid;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.*;

@RestController
@RequestMapping("/api/push-devices")
public class PushDeviceController {
    private final PushDevices devices;

    public PushDeviceController(PushDevices devices) {
        this.devices = devices;
    }

    @GetMapping("/capabilities")
    public Map<String, Boolean> capabilities() {
        return Map.of("enabled", devices.enabled());
    }

    @PostMapping
    public PushDevices.Device register(@Valid @RequestBody PushDevices.Register request) {
        return devices.register(request);
    }

    @GetMapping
    public List<PushDevices.Device> own() {
        return devices.own();
    }

    @PutMapping("/preferences")
    public ResponseEntity<Void> preferences(@Valid @RequestBody PushDevices.Preferences request) {
        devices.preferences(request);
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> remove(@PathVariable UUID id) {
        devices.remove(id);
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping
    public ResponseEntity<Void> removeSession() {
        devices.removeSession();
        return ResponseEntity.noContent().build();
    }
}
