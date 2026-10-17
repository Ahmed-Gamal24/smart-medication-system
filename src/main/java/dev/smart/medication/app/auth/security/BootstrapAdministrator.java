package dev.smart.medication.app.auth.security;

import dev.smart.medication.app.common.AuditService;
import dev.smart.medication.app.user.entity.User;
import dev.smart.medication.app.user.repository.UserRepository;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.Locale;
import java.util.Map;

/** Opt-in server-side provisioning; existing credentials are never overwritten. */
@Component
public class BootstrapAdministrator implements ApplicationRunner {
    private final UserRepository users;
    private final PasswordEncoder passwords;
    private final AuditService audit;
    private final String email;
    private final String password;

    public BootstrapAdministrator(
            UserRepository users,
            PasswordEncoder passwords,
            AuditService audit,
            @Value("${app.bootstrap-admin.email:}") String email,
            @Value("${app.bootstrap-admin.password:}") String password) {
        this.users = users;
        this.passwords = passwords;
        this.audit = audit;
        this.email = email.trim().toLowerCase(Locale.ROOT);
        this.password = password;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments arguments) {
        if (email.isBlank() && password.isBlank()) return;
        if (email.isBlank()
                || password.isBlank()
                || !email.contains("@")
                || password.length() < 16) {
            throw new IllegalStateException(
                    "Administrator bootstrap requires an email and a password of at least 16"
                            + " characters");
        }
        PasswordPolicy.validate(password);
        var existing = users.findLockedByEmail(email);
        if (existing.isPresent()) {
            if (!"admin".equals(existing.get().getRole())) {
                throw new IllegalStateException(
                        "Administrator bootstrap email is already used by another account");
            }
            return;
        }
        User admin = new User();
        admin.setFullName("Administrator");
        admin.setEmail(email);
        admin.setPasswordHash(passwords.encode(password));
        admin.setRole("admin");
        admin.setPreferredLanguage("en");
        admin.setActive(true);
        admin.setEmailVerified(true);
        users.saveAndFlush(admin);
        audit.record("ADMINISTRATOR_BOOTSTRAPPED", admin.getId(), admin.getId(), Map.of());
    }
}
