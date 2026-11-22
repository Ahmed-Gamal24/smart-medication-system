package dev.smart.medication.app.push;

import dev.smart.medication.app.auth.security.AccessPolicy;
import dev.smart.medication.app.auth.security.CurrentUser;
import dev.smart.medication.app.auth.session.SessionService;
import dev.smart.medication.app.common.SecretCipher;
import dev.smart.medication.app.user.repository.UserRepository;

import jakarta.validation.constraints.*;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.OffsetDateTime;
import java.util.*;

@Service
public class PushDevices {
    public record Register(
            @NotBlank
                    @Size(max = 512)
                    @Pattern(regexp = "(?:Expo|Exponent)PushToken\\[[A-Za-z0-9_-]{16,256}\\]")
                    String token,
            @NotBlank @Pattern(regexp = "android|ios") String platform,
            Boolean medicationEnabled) {
        @Override
        public String toString() {
            return "PushRegistration[REDACTED]";
        }
    }

    public record Preferences(boolean medicationEnabled) {}

    public record Device(UUID id, String platform, OffsetDateTime lastUsedAt, boolean active) {}

    private final JdbcTemplate jdbc;
    private final CurrentUser current;
    private final UserRepository users;
    private final SecretCipher cipher;
    private final boolean enabled;

    public PushDevices(
            JdbcTemplate jdbc,
            CurrentUser current,
            UserRepository users,
            SecretCipher cipher,
            @Value("${app.push.enabled:false}") boolean enabled) {
        this.jdbc = jdbc;
        this.current = current;
        this.users = users;
        this.cipher = cipher;
        this.enabled = enabled;
    }

    public boolean enabled() {
        return enabled;
    }

    @Transactional
    public Device register(Register request) {
        current.requireVerifiedEmail();
        if (!enabled)
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT, "Push notifications are unavailable on this server");
        users.findLockedById(current.id()).orElseThrow(AccessPolicy::notFound);
        String hash = SessionService.hash(request.token());
        UUID candidate = UUID.randomUUID();
        boolean known =
                Boolean.TRUE.equals(
                        jdbc.queryForObject(
                                "select exists(select 1 from push_registrations where token_hash=?"
                                        + " and user_id=?)",
                                Boolean.class,
                                hash,
                                current.id()));
        if (!known
                && jdbc.queryForObject(
                                "select count(*) from push_registrations where user_id=?",
                                Integer.class,
                                current.id())
                        >= 10)
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT, "Remove an old notification device before adding another");
        jdbc.update(
                "insert into"
                    + " push_registrations(id,user_id,session_id,token_hash,token_ciphertext,platform)"
                    + " values(?,?,?,?,?,?) on conflict(token_hash) do nothing",
                candidate,
                current.id(),
                current.get().sessionId(),
                hash,
                cipher.encrypt(request.token(), candidate),
                request.platform());
        UUID id =
                jdbc.queryForObject(
                        "select id from push_registrations where token_hash=? for update",
                        UUID.class,
                        hash);
        jdbc.update(
                """
update push_registrations set bound_at=case when user_id<>? then now() else bound_at end,
  user_id=?,session_id=?,token_ciphertext=?,platform=?,medication_enabled=?,is_active=true,last_used_at=now() where id=?
""",
                current.id(),
                current.id(),
                current.get().sessionId(),
                cipher.encrypt(request.token(), id),
                request.platform(),
                !Boolean.FALSE.equals(request.medicationEnabled()),
                id);
        jdbc.update(
                "delete from push_jobs where registration_id=? and notification_id in(select id"
                        + " from notifications where user_id<>?)",
                id,
                current.id());
        return own().stream().filter(device -> device.id().equals(id)).findFirst().orElseThrow();
    }

    public List<Device> own() {
        return jdbc.query(
                "select id,platform,last_used_at,is_active from push_registrations where user_id=?"
                        + " order by last_used_at desc limit 10",
                (row, n) ->
                        new Device(
                                row.getObject(1, UUID.class),
                                row.getString(2),
                                row.getObject(3, OffsetDateTime.class),
                                row.getBoolean(4)),
                current.id());
    }

    public void preferences(Preferences value) {
        jdbc.update(
                "update push_registrations set medication_enabled=? where session_id=? and"
                        + " user_id=?",
                value.medicationEnabled(),
                current.get().sessionId(),
                current.id());
    }

    public void remove(UUID id) {
        jdbc.update("delete from push_registrations where id=? and user_id=?", id, current.id());
    }

    public void removeSession() {
        jdbc.update(
                "delete from push_registrations where session_id=? and user_id=?",
                current.get().sessionId(),
                current.id());
    }
}
