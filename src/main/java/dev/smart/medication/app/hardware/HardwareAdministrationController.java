package dev.smart.medication.app.hardware;

import jakarta.validation.Valid;

import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

@RestController
@RequestMapping("/api/admin/hardware-assets")
public class HardwareAdministrationController {
    private final HardwareRegistry registry;

    public HardwareAdministrationController(HardwareRegistry registry) {
        this.registry = registry;
    }

    @PostMapping
    public ResponseEntity<HardwareRegistry.Credential> provision(
            @Valid @RequestBody HardwareRegistry.Provision request) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(registry.provision(request));
    }

    @PostMapping("/{id}/rotate")
    public ResponseEntity<HardwareRegistry.Credential> rotate(
            @PathVariable UUID id, @Valid @RequestBody HardwareRegistry.Reason request) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(registry.rotate(id, request));
    }

    @PostMapping("/{id}/manifest")
    public ResponseEntity<Void> manifest(
            @PathVariable UUID id, @Valid @RequestBody HardwareRegistry.Manifest request) {
        registry.manifest(id, request);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{id}/revoke")
    public ResponseEntity<Void> revoke(
            @PathVariable UUID id, @Valid @RequestBody HardwareRegistry.Reason request) {
        registry.revoke(id, request);
        return ResponseEntity.noContent().build();
    }
}
