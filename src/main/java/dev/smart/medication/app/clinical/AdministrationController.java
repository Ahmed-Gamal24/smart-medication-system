package dev.smart.medication.app.clinical;

import dev.smart.medication.app.auth.security.CurrentUser;
import dev.smart.medication.app.common.AuditService;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;

import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/admin")
@Validated
public class AdministrationController {
    private final DoctorApplications applications;
    private final AuditService audit;
    private final CurrentUser current;

    public AdministrationController(
            DoctorApplications applications, AuditService audit, CurrentUser current) {
        this.applications = applications;
        this.audit = audit;
        this.current = current;
    }

    @GetMapping("/doctor-applications")
    public List<DoctorApplications.Application> pending(
            @RequestParam(defaultValue = "50") @Min(1) @Max(100) int limit,
            @RequestParam(defaultValue = "0") @Min(0) int offset) {
        return applications.pending(limit, offset);
    }

    @PostMapping("/doctor-applications/{id}/review")
    public DoctorApplications.Application review(
            @PathVariable UUID id, @Valid @RequestBody DoctorApplications.Review request) {
        return applications.review(id, request);
    }

    @GetMapping("/audit-events")
    public List<AuditService.Event> events(
            @RequestParam(defaultValue = "50") @Min(1) @Max(100) int limit,
            @RequestParam(defaultValue = "0") @Min(0) int offset) {
        current.requireRole("admin");
        return audit.latest(limit, offset);
    }

    @PostMapping("/doctors/{id}/revoke")
    public void revokeApproval(
            @PathVariable UUID id, @Valid @RequestBody DoctorApplications.Reason request) {
        applications.revokeApproval(id, request);
    }
}
