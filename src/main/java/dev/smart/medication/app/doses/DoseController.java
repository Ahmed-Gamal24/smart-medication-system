package dev.smart.medication.app.doses;

import jakarta.validation.Valid;

import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/dose-occurrences")
public class DoseController {
    private final DoseOccurrences doses;

    public DoseController(DoseOccurrences doses) {
        this.doses = doses;
    }

    @GetMapping
    public List<DoseOccurrences.Occurrence> list(
            @RequestParam UUID patientId,
            @RequestParam LocalDate from,
            @RequestParam LocalDate to) {
        return doses.list(patientId, from, to);
    }

    @PostMapping("/{id}/confirm")
    public DoseOccurrences.Occurrence confirm(
            @PathVariable UUID id, @Valid @RequestBody DoseOccurrences.Confirm request) {
        return doses.confirm(id, request);
    }

    @PostMapping("/confirm-alarm")
    public DoseOccurrences.Occurrence confirmAlarm(
            @Valid @RequestBody DoseOccurrences.AlarmConfirm request) {
        return doses.confirmAlarm(request);
    }
}
