package dev.smart.medication.app.records;

import jakarta.validation.Valid;
import java.util.*;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api")
public class PatientRecordController {
    private final PatientRecordCommands records;
    public PatientRecordController(PatientRecordCommands records) {
        this.records = records;
    }
    @PostMapping("/personal-plans")
    public PatientRecordCommands.Created create(
        @Valid @RequestBody PatientRecordCommands.Plan request) {
        return records.save(request, null);
    }
    @PostMapping("/personal-plans/{id}/revisions")
    public PatientRecordCommands.Created revise(
        @PathVariable UUID id, @Valid @RequestBody PatientRecordCommands.Plan request) {
        return records.save(request, id);
    }
    @PostMapping("/personal-plans/{id}/archive")
    public void archive(@PathVariable UUID id) {
        records.archive(id);
    }
    @GetMapping("/patient-visits")
    public List<PatientRecordCommands.Visit> visits(@RequestParam UUID patientId) {
        return records.visits(patientId);
    }
    @GetMapping("/patient-visits/{id}")
    public PatientRecordCommands.Visit visit(@PathVariable UUID id) {
        return records.visit(id);
    }
    @PostMapping("/patient-visits")
    public PatientRecordCommands.Visit addVisit(
        @Valid @RequestBody PatientRecordCommands.VisitRequest request) {
        return records.addVisit(request);
    }
}
