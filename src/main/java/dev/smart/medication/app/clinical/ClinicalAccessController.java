package dev.smart.medication.app.clinical;

import jakarta.validation.Valid;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api")
public class ClinicalAccessController {
    private final DoctorApplications applications;
    private final DoctorPatientRelations relations;

    public ClinicalAccessController(
            DoctorApplications applications, DoctorPatientRelations relations) {
        this.applications = applications;
        this.relations = relations;
    }

    @PostMapping("/doctor-applications")
    @ResponseStatus(HttpStatus.CREATED)
    public DoctorApplications.Application submit(
            @Valid @RequestBody DoctorApplications.Submit request) {
        return applications.submit(request);
    }

    @GetMapping("/doctor-applications/me")
    public DoctorApplications.Application ownApplication() {
        return applications.own();
    }

    @PostMapping("/doctor-patient-relations")
    @ResponseStatus(HttpStatus.CREATED)
    public DoctorPatientRelations.Relation request(
            @Valid @RequestBody DoctorPatientRelations.Request request) {
        return relations.request(request);
    }

    @GetMapping("/doctor-patient-relations")
    public List<DoctorPatientRelations.Relation> ownRelations(
            @RequestParam(required = false) String q,
            @RequestParam(required = false) String status) {
        return relations.own(q, status);
    }

    @GetMapping("/doctor-patient-relations/pending")
    public DoctorPatientRelations.PendingRequests pendingRequests() {
        return relations.pendingRequests();
    }

    @GetMapping("/doctor-patient-relations/{id}")
    public DoctorPatientRelations.Relation relation(@PathVariable UUID id) {
        return relations.one(id);
    }

    @PutMapping("/doctor-patient-relations/{id}")
    public DoctorPatientRelations.Relation respond(
            @PathVariable UUID id, @Valid @RequestBody DoctorPatientRelations.Respond request) {
        return relations.respond(id, request);
    }
}
