package dev.smart.medication.app.administration;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;

import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;

import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/admin/platform")
@Validated
public class PlatformAdministrationController {
    private final PlatformAdministration platform;
    private final dev.smart.medication.app.clinical.DoctorApplications applications;
    public PlatformAdministrationController(PlatformAdministration platform,
            dev.smart.medication.app.clinical.DoctorApplications applications) {
        this.platform = platform; this.applications = applications;
    }

    @GetMapping("/applications")
    public PlatformAdministration.Page<dev.smart.medication.app.clinical.DoctorApplications.Application> applications(
            @RequestParam(defaultValue = "pending") String status,
            @RequestParam(defaultValue = "") @Size(max = 120) String q,
            @RequestParam(defaultValue = "25") @Min(1) @Max(100) int limit,
            @RequestParam(defaultValue = "0") @Min(0) @Max(100000) int offset) {
        return applications.forAdministration(status, q.trim(), limit, offset);
    }

    @GetMapping("/overview")
    public Map<String, Object> overview() { return platform.overview(); }

    @GetMapping("/accounts")
    public PlatformAdministration.Page<PlatformAdministration.Account> accounts(
            @RequestParam(defaultValue = "") @Size(max = 120) String q,
            @RequestParam(defaultValue = "all") String role,
            @RequestParam(defaultValue = "all") String state,
            @RequestParam(defaultValue = "25") @Min(1) @Max(100) int limit,
            @RequestParam(defaultValue = "0") @Min(0) @Max(100000) int offset) {
        return platform.accounts(q.trim(), role, state, limit, offset);
    }

    @GetMapping("/accounts/{id}")
    public PlatformAdministration.Account account(@PathVariable UUID id) { return platform.account(id); }

    @PostMapping("/accounts/{id}/status")
    public PlatformAdministration.Account status(@PathVariable UUID id,
            @Valid @RequestBody PlatformAdministration.AccountChange change) {
        return platform.changeAccount(id, change);
    }

    @PostMapping("/accounts/{id}/revoke-sessions")
    public void revokeSessions(@PathVariable UUID id,
            @Valid @RequestBody PlatformAdministration.SessionChange change) { platform.revokeSessions(id, change); }

    @GetMapping("/activity")
    public PlatformAdministration.Page<PlatformAdministration.Activity> activity(
            @RequestParam(defaultValue = "") @Size(max = 120) String q,
            @RequestParam(defaultValue = "25") @Min(1) @Max(100) int limit,
            @RequestParam(defaultValue = "0") @Min(0) @Max(100000) int offset) {
        return platform.activity(q.trim(), limit, offset);
    }

    @GetMapping("/operations")
    public Map<String, Object> operations() { return platform.operations(); }

    @GetMapping("/devices")
    public PlatformAdministration.Page<PlatformAdministration.Device> devices(
            @RequestParam(defaultValue = "") @Size(max = 120) String q,
            @RequestParam(defaultValue = "25") @Min(1) @Max(100) int limit,
            @RequestParam(defaultValue = "0") @Min(0) @Max(100000) int offset) {
        return platform.devices(q.trim(), limit, offset);
    }
}
