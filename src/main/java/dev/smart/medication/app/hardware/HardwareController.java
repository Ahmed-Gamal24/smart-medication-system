package dev.smart.medication.app.hardware;

import jakarta.validation.Valid;

import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/hardware")
public class HardwareController {
    private final HardwareRegistry registry;

    public HardwareController(HardwareRegistry registry) {
        this.registry = registry;
    }

    @PostMapping("/pairing-ticket")
    public ResponseEntity<HardwareRegistry.Ticket> ticket() {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(registry.ticket());
    }

    @PostMapping("/heartbeat")
    public Map<String, Object> heartbeat(@Valid @RequestBody HardwareRegistry.Heartbeat request) {
        return registry.heartbeat(request);
    }

    @GetMapping("/config")
    public HardwareRegistry.Configuration configuration() {
        return registry.configuration();
    }

    @PostMapping("/confirm-dose")
    public dev.smart.medication.app.doses.DoseOccurrences.Occurrence confirm(
            @Valid @RequestBody HardwareRegistry.ConfirmDose request) {
        return registry.confirmDose(request);
    }

    @PostMapping("/events")
    public HardwareRegistry.Acknowledged event(@Valid @RequestBody HardwareRegistry.Event request) {
        return registry.event(request);
    }
}
