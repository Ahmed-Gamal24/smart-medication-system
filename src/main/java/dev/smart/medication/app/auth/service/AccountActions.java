package dev.smart.medication.app.auth.service;

import dev.smart.medication.app.auth.security.CurrentUser;
import dev.smart.medication.app.auth.security.PasswordPolicy;
import dev.smart.medication.app.auth.session.SessionService;
import dev.smart.medication.app.auth.session.SessionStore;
import dev.smart.medication.app.common.AuditService;
import dev.smart.medication.app.delivery.EmailOutbox;
import dev.smart.medication.app.user.entity.User;
import dev.smart.medication.app.user.repository.UserRepository;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Base64;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

@Service
public class AccountActions {
    private record Action(
            UUID userId,
            String purpose,
            String targetEmail,
            long version,
            OffsetDateTime expiresAt,
            OffsetDateTime consumedAt) {}

    private final JdbcTemplate jdbc;
    private final UserRepository users;
    private final EmailOutbox emails;
    private final PasswordEncoder passwords;
    private final SessionStore sessions;
    private final AuditService audit;
    private final Clock clock;
    private final String publicUrl;
    private final CurrentUser current;
    private final dev.smart.medication.app.privacy.AccountErasure erasure;
    private final dev.smart.medication.app.auth.security.RateLimits limits;
    private final boolean rateLimitEnabled;
    private final SecureRandom random = new SecureRandom();

    public AccountActions(
            JdbcTemplate jdbc,
            UserRepository users,
            EmailOutbox emails,
            PasswordEncoder passwords,
            SessionStore sessions,
            AuditService audit,
            Clock clock,
            @Value("${app.public-url}") String publicUrl,
            CurrentUser current,
            dev.smart.medication.app.privacy.AccountErasure erasure,
            dev.smart.medication.app.auth.security.RateLimits limits,
            @Value("${app.security.rate-limit.enabled:true}") boolean rateLimitEnabled) {
        this.jdbc = jdbc;
        this.users = users;
        this.emails = emails;
        this.passwords = passwords;
        this.sessions = sessions;
        this.audit = audit;
        this.clock = clock;
        this.publicUrl = publicUrl.replaceAll("/+$", "");
        this.current = current;
        this.erasure = erasure;
        this.limits = limits;
        this.rateLimitEnabled = rateLimitEnabled;
    }

    @Transactional
    public void requestVerification(String email) {
        users.findLockedByEmail(normalize(email))
                .filter(User::isActive)
                .filter(user -> !user.isEmailVerified())
                .ifPresent(
                        user -> issue(user, "verify_email", user.getEmail(), Duration.ofHours(24)));
    }

    @Transactional
    public void requestReset(String email) {
        users.findLockedByEmail(normalize(email))
                .filter(User::isActive)
                .ifPresent(
                        user ->
                                issue(
                                        user,
                                        "reset_password",
                                        user.getEmail(),
                                        Duration.ofMinutes(20)));
    }

    public void issueInitialVerification(User user) {
        issue(user, "verify_email", user.getEmail(), Duration.ofHours(24));
    }

    @Transactional
    public void requestDeletion(String email) {
        users.findLockedByEmail(normalize(email))
                .filter(User::isActive)
                .ifPresent(
                        user ->
                                issue(
                                        user,
                                        "delete_account",
                                        user.getEmail(),
                                        Duration.ofMinutes(20)));
    }

    @Transactional
    public void confirmDeletion(String token) {
        erasure.erase(consume(token, "delete_account"));
    }

    @Transactional
    public void requestEmailChange(String nextEmail, String currentPassword) {
        User user = users.findLockedById(current.id()).orElseThrow(this::invalid);
        if (PasswordPolicy.exceedsByteLimit(currentPassword)
                || !passwords.matches(currentPassword, user.getPasswordHash())) {
            throw new org.springframework.security.authentication.BadCredentialsException(
                    "Invalid current password");
        }
        String target = normalize(nextEmail);
        if (target.equals(user.getEmail()) || users.findByEmail(target).isPresent()) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT, "This email cannot be used for the requested change");
        }
        issue(user, "change_email", target, Duration.ofMinutes(20));
    }

    @Transactional
    public void confirmEmailChange(String token) {
        String hash = SessionService.hash(token);
        Action action = find(hash);
        User user = consume(token, "change_email");
        if (users.findByEmail(action.targetEmail()).isPresent()) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT, "This email is no longer available");
        }
        String oldEmail = user.getEmail();
        user.setEmail(action.targetEmail());
        user.setEmailVerified(true);
        user.invalidateCredentials();
        sessions.revokeAll(user.getId());
        invalidateAll(user.getId());
        audit.record("EMAIL_CHANGED", user.getId(), user.getId(), Map.of());
        emails.enqueue(
                user.getId(),
                "security_notice",
                oldEmail,
                "Your Smart Medication email changed",
                "Your account email changed and all sessions were signed out. If you did not make"
                        + " this change, contact support immediately.");
    }

    @Transactional
    public void verify(String token) {
        User user = consume(token, "verify_email");
        user.setEmailVerified(true);
        audit.record("EMAIL_VERIFIED", user.getId(), user.getId(), Map.of());
    }

    @Transactional
    public void resetPassword(String token, String password) {
        PasswordPolicy.validate(password);
        User user = consume(token, "reset_password");
        user.setPasswordHash(passwords.encode(password));
        user.setEmailVerified(true);
        user.invalidateCredentials();
        sessions.revokeAll(user.getId());
        invalidateAll(user.getId());
        audit.record("PASSWORD_RESET", user.getId(), user.getId(), Map.of());
        emails.enqueue(
                user.getId(),
                "security_notice",
                user.getEmail(),
                "Your Smart Medication password changed",
                "Your password was reset and all sessions were signed out. If you did not make this"
                        + " change, contact support immediately.");
    }

    public void invalidateAll(UUID userId) {
        jdbc.update(
                "update account_action_tokens set consumed_at = coalesce(consumed_at, now()) where"
                        + " user_id = ?",
                userId);
        emails.cancel(userId, "verify_email");
        emails.cancel(userId, "reset_password");
        emails.cancel(userId, "change_email");
        emails.cancel(userId, "delete_account");
    }

    private void issue(User user, String purpose, String targetEmail, Duration lifetime) {
        OffsetDateTime now = now();
        // Avoid duplicate messages from repeated button presses. Public responses stay generic.
        boolean recent =
                Boolean.TRUE.equals(
                        jdbc.queryForObject(
                                """
                                select exists(select 1 from account_action_tokens where user_id = ? and purpose = ?
                                    and created_at > now() - interval '1 minute' and consumed_at is null)
                                """,
                                Boolean.class,
                                user.getId(),
                                purpose));
        if (recent) return;
        if (rateLimitEnabled) {
            try {
                limits.consume("email-hour", targetEmail, 3, Duration.ofHours(1));
                limits.consume("email-day", targetEmail, 10, Duration.ofDays(1));
            } catch (dev.smart.medication.app.auth.security.RateLimitExceeded suppressed) {
                return;
            }
        }
        jdbc.update(
                "update account_action_tokens set consumed_at = now() where user_id = ? and purpose"
                        + " = ? and consumed_at is null",
                user.getId(),
                purpose);
        emails.cancel(user.getId(), purpose);
        byte[] bytes = new byte[32];
        random.nextBytes(bytes);
        String secret = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        jdbc.update(
                """
                insert into account_action_tokens(token_hash, user_id, purpose, target_email, security_version, expires_at)
                values (?, ?, ?, ?, ?, ?)
                """,
                SessionService.hash(secret),
                user.getId(),
                purpose,
                targetEmail,
                user.getSecurityVersion(),
                now.plus(lifetime));
        boolean verify = "verify_email".equals(purpose);
        boolean changeEmail = "change_email".equals(purpose);
        boolean deletion = "delete_account".equals(purpose);
        String link =
                publicUrl
                        + (deletion
                                ? "/account/delete-account.html#token="
                                : verify
                                        ? "/account/verify-email.html#token="
                                        : changeEmail
                                                ? "/account/change-email.html#token="
                                                : "/account/reset-password.html#token=")
                        + secret
                        + "&lang="
                        + user.getPreferredLanguage();
        String subject =
                deletion
                        ? "Confirm deletion of your Smart Medication account"
                        : verify
                                ? "Verify your Smart Medication email"
                                : changeEmail
                                        ? "Confirm your Smart Medication email change"
                                        : "Reset your Smart Medication password";
        String body =
                deletion
                        ? "You requested account deletion. Review the removal details and confirm"
                                + " within 20 minutes:\n"
                        : verify
                                ? "Verify your email using this one-time link (valid for 24"
                                        + " hours):\n"
                                : "Confirm this account action using this one-time link (valid for"
                                        + " 20 minutes):\n";
        emails.enqueue(
                user.getId(),
                purpose,
                targetEmail,
                subject,
                body
                        + link
                        + "\n\n"
                        + "If you did not request this action, ignore this message. Never share"
                        + " this link.");
    }

    private User consume(String token, String purpose) {
        String hash = SessionService.hash(token);
        var action = find(hash);
        User user = users.findLockedById(action.userId()).orElseThrow(this::invalid);
        action = find(hash);
        if (!user.isActive()
                || !purpose.equals(action.purpose())
                || action.consumedAt() != null
                || !action.expiresAt().isAfter(now())
                || action.version() != user.getSecurityVersion()
                || (!"change_email".equals(purpose)
                        && !user.getEmail().equals(action.targetEmail()))) throw invalid();
        jdbc.update(
                "update account_action_tokens set consumed_at = ? where token_hash = ?",
                now(),
                hash);
        return user;
    }

    private Action find(String hash) {
        return jdbc
                .query(
                        "select * from account_action_tokens where token_hash = ?",
                        (row, number) ->
                                new Action(
                                        row.getObject("user_id", UUID.class),
                                        row.getString("purpose"),
                                        row.getString("target_email"),
                                        row.getLong("security_version"),
                                        row.getObject("expires_at", OffsetDateTime.class),
                                        row.getObject("consumed_at", OffsetDateTime.class)),
                        hash)
                .stream()
                .findFirst()
                .orElseThrow(this::invalid);
    }

    private ResponseStatusException invalid() {
        return new ResponseStatusException(
                HttpStatus.BAD_REQUEST, "Invalid or expired account-action link");
    }

    private String normalize(String email) {
        return email.trim().toLowerCase(Locale.ROOT);
    }

    private OffsetDateTime now() {
        return OffsetDateTime.ofInstant(clock.instant(), ZoneOffset.UTC);
    }
}
