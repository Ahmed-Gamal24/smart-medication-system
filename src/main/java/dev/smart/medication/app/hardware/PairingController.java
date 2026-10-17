package dev.smart.medication.app.hardware;

import jakarta.validation.Valid;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

@RestController
@RequestMapping("/api/device-pairing")
public class PairingController {
    private final HardwareRegistry registry;

    public PairingController(HardwareRegistry registry) {
        this.registry = registry;
    }

    @PostMapping("/claim")
    public HardwareRegistry.Paired claim(@Valid @RequestBody HardwareRegistry.Claim request) {
        return registry.claim(request);
    }

    @GetMapping("/{boxId}")
    public HardwareRegistry.Paired details(@PathVariable UUID boxId) {
        return registry.pairing(boxId);
    }

    @DeleteMapping("/{boxId}")
    public ResponseEntity<Void> unpair(@PathVariable UUID boxId) {
        registry.unpair(boxId);
        return ResponseEntity.noContent().build();
    }
}
