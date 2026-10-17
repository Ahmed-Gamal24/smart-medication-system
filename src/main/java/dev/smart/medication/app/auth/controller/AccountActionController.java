package dev.smart.medication.app.auth.controller;

import dev.smart.medication.app.auth.service.AccountActions;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

@RestController
@RequestMapping("/auth")
public class AccountActionController {
    public record EmailRequest(@NotBlank @Email @Size(max = 255) String email) {
        @Override
        public String toString() {
            return "EmailRequest[REDACTED]";
        }
    }

    public record TokenRequest(@NotBlank @Size(max = 512) String token) {
        @Override
        public String toString() {
            return "TokenRequest[REDACTED]";
        }
    }

    public record ResetRequest(
            @NotBlank @Size(max = 512) String token,
            @NotBlank @Size(min = 8, max = 72) String newPassword) {
        @Override
        public String toString() {
            return "ResetRequest[REDACTED]";
        }
    }

    public record ChangeEmailRequest(
            @NotBlank @Email @Size(max = 255) String newEmail, @NotBlank String currentPassword) {
        @Override
        public String toString() {
            return "ChangeEmailRequest[REDACTED]";
        }
    }

    private final AccountActions actions;

    public AccountActionController(AccountActions actions) {
        this.actions = actions;
    }

    @PostMapping("/request-verification")
    public ResponseEntity<Map<String, String>> requestVerification(
            @Valid @RequestBody EmailRequest request) {
        actions.requestVerification(request.email());
        return accepted();
    }

    @PostMapping("/forgot-password")
    public ResponseEntity<Map<String, String>> forgotPassword(
            @Valid @RequestBody EmailRequest request) {
        actions.requestReset(request.email());
        return accepted();
    }

    @PostMapping("/verify-email")
    public ResponseEntity<Void> verify(@Valid @RequestBody TokenRequest request) {
        actions.verify(request.token());
        return ResponseEntity.noContent().cacheControl(CacheControl.noStore()).build();
    }

    @PostMapping("/reset-password")
    public ResponseEntity<Void> reset(@Valid @RequestBody ResetRequest request) {
        actions.resetPassword(request.token(), request.newPassword());
        return ResponseEntity.noContent().cacheControl(CacheControl.noStore()).build();
    }

    @PostMapping("/change-email")
    public ResponseEntity<Map<String, String>> changeEmail(
            @Valid @RequestBody ChangeEmailRequest request) {
        actions.requestEmailChange(request.newEmail(), request.currentPassword());
        return accepted();
    }

    @PostMapping("/confirm-email-change")
    public ResponseEntity<Void> confirmEmailChange(@Valid @RequestBody TokenRequest request) {
        actions.confirmEmailChange(request.token());
        return ResponseEntity.noContent().cacheControl(CacheControl.noStore()).build();
    }

    @PostMapping("/request-account-deletion")
    public ResponseEntity<Map<String, String>> requestDeletion(
            @Valid @RequestBody EmailRequest request) {
        actions.requestDeletion(request.email());
        return accepted();
    }

    @PostMapping("/confirm-account-deletion")
    public ResponseEntity<Void> confirmDeletion(@Valid @RequestBody TokenRequest request) {
        actions.confirmDeletion(request.token());
        return ResponseEntity.noContent().cacheControl(CacheControl.noStore()).build();
    }

    private ResponseEntity<Map<String, String>> accepted() {
        return ResponseEntity.accepted()
                .cacheControl(CacheControl.noStore())
                .body(Map.of("message", "If the account is eligible, an email will be sent."));
    }
}
