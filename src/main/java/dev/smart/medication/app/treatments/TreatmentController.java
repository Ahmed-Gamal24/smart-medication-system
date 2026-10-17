package dev.smart.medication.app.treatments;

import jakarta.validation.Valid;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/treatments")
public class TreatmentController {
    private final TreatmentCommands treatments;
    private final TreatmentReadModel reader;

    public TreatmentController(TreatmentCommands treatments, TreatmentReadModel reader) {
        this.treatments = treatments;
        this.reader = reader;
    }

    @GetMapping
    public java.util.List<TreatmentReadModel.Treatment> list(
            @RequestParam(required = false) java.util.UUID patientId,
            @RequestParam(required = false) String status) {
        return reader.list(patientId, status);
    }

    @PostMapping
    public ResponseEntity<TreatmentCommands.Created> create(
            @Valid @RequestBody TreatmentCommands.Create request) {
        return ResponseEntity.ok(treatments.create(request));
    }
}
