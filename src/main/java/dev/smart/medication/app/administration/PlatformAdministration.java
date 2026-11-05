package dev.smart.medication.app.administration;

import dev.smart.medication.app.auth.security.AccessPolicy;
import dev.smart.medication.app.auth.security.CurrentUser;
import dev.smart.medication.app.auth.session.SessionStore;
import dev.smart.medication.app.common.AuditService;
import dev.smart.medication.app.user.repository.UserRepository;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import tools.jackson.databind.json.JsonMapper;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/** Operator metadata only: no treatment records, delivery bodies or device credentials. */
@Service
public class PlatformAdministration {
    public record Page<T>(List<T> items, long total, int limit, int offset) {}
    public record Account(UUID id, String fullName, String email, String role, boolean active,
            boolean emailVerified, long securityVersion, OffsetDateTime createdAt) {}
    public record AccountChange(@NotNull Boolean active, @NotNull @Min(0) Long securityVersion,
            @NotBlank @Size(max = 1000) String reason) {}
    public record SessionChange(@NotNull @Min(0) Long securityVersion,
            @NotBlank @Size(max = 1000) String reason) {}
    public record Activity(UUID id, UUID actorId, String actorName, UUID targetId, String targetName,
            String eventType, OffsetDateTime occurredAt, Object details) {}
    public record Device(UUID id, String serial, boolean active, boolean paired, int slotCount,
            String firmwareVersion, OffsetDateTime lastSeenAt, OffsetDateTime provisionedAt) {}

    private final JdbcTemplate jdbc;
    private final CurrentUser current;
    private final UserRepository users;
    private final SessionStore sessions;
    private final AuditService audit;
    private final JsonMapper json;
    private final boolean jobsEnabled;
    private final boolean pushEnabled;

    public PlatformAdministration(JdbcTemplate jdbc, CurrentUser current, UserRepository users,
            SessionStore sessions, AuditService audit, JsonMapper json,
            @Value("${app.jobs.enabled:true}") boolean jobsEnabled,
            @Value("${app.push.enabled:false}") boolean pushEnabled) {
        this.jdbc = jdbc; this.current = current; this.users = users; this.sessions = sessions;
        this.audit = audit; this.json = json; this.jobsEnabled = jobsEnabled; this.pushEnabled = pushEnabled;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> overview() {
        current.requireRole("admin");
        var counts = jdbc.queryForMap("""
                select count(*) as total,
                  count(*) filter(where role='patient') as patients,
                  count(*) filter(where role='doctor') as doctors,
                  count(*) filter(where role='caregiver') as caregivers,
                  count(*) filter(where role='doctor_pending') as pending_doctors,
                  count(*) filter(where not is_active) as suspended,
                  count(*) filter(where not email_verified) as unverified,
                  count(*) filter(where created_at>=now()-interval '7 days') as new_this_week
                from users
                """);
        var applications = jdbc.queryForMap("""
                select count(*) filter(where status='pending') as pending,
                  count(*) filter(where status='approved') as approved,
                  count(*) filter(where status='rejected') as rejected
                from doctor_applications
                """);
        var growth = jdbc.queryForList("""
                select d::date as day, count(u.id) as registrations
                from generate_series((now() at time zone 'UTC')::date-6,
                  (now() at time zone 'UTC')::date, interval '1 day') d
                left join users u on (u.created_at at time zone 'UTC')::date=d::date
                group by d order by d
                """);
        return Map.of("accounts", counts, "applications", applications, "registrations", growth,
                "operations", operations(), "administrator", account(current.id()),
                "generatedAt", OffsetDateTime.now(java.time.ZoneOffset.UTC));
    }

    public Page<Account> accounts(String query, String role, String state, int limit, int offset) {
        current.requireRole("admin");
        allowed(role, List.of("all", "patient", "caregiver", "doctor_pending", "doctor", "admin"));
        allowed(state, List.of("all", "active", "suspended", "unverified"));
        String where = " where (?='' or position(lower(?) in lower(coalesce(full_name,'') || ' ' || email || ' ' || id::text))>0)"
                + " and (?='all' or role=?) and (?='all' or (?='active' and is_active)"
                + " or (?='suspended' and not is_active) or (?='unverified' and not email_verified))";
        Object[] filters = {query, query, role, role, state, state, state, state};
        long total = jdbc.queryForObject("select count(*) from users" + where, Long.class, filters);
        var args = new java.util.ArrayList<Object>(List.of(filters)); args.add(limit); args.add(offset);
        var rows = jdbc.query("select id,full_name,email,role,is_active,email_verified,security_version,created_at from users"
                + where + " order by created_at desc,id limit ? offset ?", (r, n) -> new Account(
                        r.getObject("id", UUID.class), r.getString("full_name"), r.getString("email"),
                        r.getString("role"), r.getBoolean("is_active"), r.getBoolean("email_verified"),
                        r.getLong("security_version"), r.getObject("created_at", OffsetDateTime.class)), args.toArray());
        return new Page<>(rows, total, limit, offset);
    }

    public Account account(UUID id) {
        current.requireRole("admin");
        var u = users.findById(id).orElseThrow(AccessPolicy::notFound);
        return new Account(u.getId(), u.getFullName(), u.getEmail(), u.getRole(), u.isActive(),
                u.isEmailVerified(), u.getSecurityVersion(), u.getCreatedAt());
    }

    @Transactional
    public Account changeAccount(UUID id, AccountChange change) {
        current.requireRole("admin");
        var u = users.findLockedById(id).orElseThrow(AccessPolicy::notFound);
        CurrentUser.require(!"admin".equals(u.getRole()) && !current.id().equals(id));
        revision(u.getSecurityVersion(), change.securityVersion());
        if (u.isActive() == change.active()) throw conflict("The account state has already changed");
        u.setActive(change.active()); u.invalidateCredentials(); sessions.revokeAll(id);
        users.saveAndFlush(u);
        audit.record(change.active() ? "ACCOUNT_REACTIVATED" : "ACCOUNT_SUSPENDED", current.id(), id,
                Map.of("reason", change.reason().trim()));
        return account(id);
    }

    @Transactional
    public void revokeSessions(UUID id, SessionChange change) {
        current.requireRole("admin");
        var u = users.findLockedById(id).orElseThrow(AccessPolicy::notFound);
        CurrentUser.require(!"admin".equals(u.getRole()) && !current.id().equals(id));
        revision(u.getSecurityVersion(), change.securityVersion());
        u.invalidateCredentials(); sessions.revokeAll(id); users.saveAndFlush(u);
        audit.record("ACCOUNT_SESSIONS_REVOKED", current.id(), id, Map.of("reason", change.reason().trim()));
    }

    public Page<Activity> activity(String query, int limit, int offset) {
        current.requireRole("admin");
        String from = " from audit_events a left join users actor on actor.id=a.actor_user_id"
                + " left join users target on target.id=a.target_user_id";
        String where = " where (?='' or position(lower(?) in lower(a.event_type || ' ' || coalesce(actor.full_name,'')"
                + " || ' ' || coalesce(target.full_name,'') || ' ' || coalesce(a.target_user_id::text,'')"
                + " || ' ' || coalesce(a.actor_user_id::text,'')))>0)";
        long total = jdbc.queryForObject("select count(*)" + from + where, Long.class, query, query);
        var rows = jdbc.query("select a.*,actor.full_name as actor_name,target.full_name as target_name"
                + from + where + " order by a.occurred_at desc,a.id limit ? offset ?",
                (r, n) -> new Activity(r.getObject("id", UUID.class), r.getObject("actor_user_id", UUID.class),
                        r.getString("actor_name"), r.getObject("target_user_id", UUID.class), r.getString("target_name"),
                        r.getString("event_type"), r.getObject("occurred_at", OffsetDateTime.class),
                        json.readTree(r.getString("details"))), query, query, limit, offset);
        return new Page<>(rows, total, limit, offset);
    }

    public Map<String, Object> operations() {
        current.requireRole("admin");
        var mail = jdbc.queryForMap("""
                select count(*) filter(where state in ('pending','sending')) as queued,
                  count(*) filter(where state='failed') as failed,
                  count(*) filter(where state='sent' and sent_at>=now()-interval '24 hours') as sent_24h,
                  min(created_at) filter(where state in ('pending','sending')) as oldest_queued_at
                from outbound_emails
                """);
        var push = jdbc.queryForMap("""
                select count(*) filter(where state in ('pending','sending','awaiting_receipt','checking_receipt')) as queued,
                  count(*) filter(where state='failed') as failed,
                  count(*) filter(where state='sent') as sent from push_jobs
                """);
        var devices = jdbc.queryForMap("""
                select count(*) as total, count(*) filter(where is_active) as active,
                  count(*) filter(where is_active and last_seen_at>now()-interval '90 seconds') as online
                from hardware_assets
                """);
        return Map.of("database", "up", "jobsEnabled", jobsEnabled, "pushEnabled", pushEnabled,
                "email", mail, "push", push, "devices", devices,
                "checkedAt", OffsetDateTime.now(java.time.ZoneOffset.UTC));
    }

    public Page<Device> devices(String query, int limit, int offset) {
        current.requireRole("admin");
        String where = " where (?='' or position(lower(?) in lower(serial))>0)";
        long total = jdbc.queryForObject("select count(*) from hardware_assets" + where, Long.class, query, query);
        var rows = jdbc.query("select id,serial,is_active,paired_box_id is not null as paired,slot_count,"
                + "firmware_version,last_seen_at,provisioned_at from hardware_assets" + where
                + " order by provisioned_at desc,id limit ? offset ?", (r, n) -> new Device(
                        r.getObject("id", UUID.class), r.getString("serial"), r.getBoolean("is_active"),
                        r.getBoolean("paired"), r.getInt("slot_count"), r.getString("firmware_version"),
                        r.getObject("last_seen_at", OffsetDateTime.class), r.getObject("provisioned_at", OffsetDateTime.class)),
                query, query, limit, offset);
        return new Page<>(rows, total, limit, offset);
    }

    private void allowed(String value, List<String> values) {
        if (!values.contains(value)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid filter");
    }
    private void revision(long actual, long expected) {
        if (actual != expected) throw conflict("The account changed; reload before continuing");
    }
    private ResponseStatusException conflict(String message) {
        return new ResponseStatusException(HttpStatus.CONFLICT, message);
    }
}
