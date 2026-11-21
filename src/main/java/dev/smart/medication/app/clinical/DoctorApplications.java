package dev.smart.medication.app.clinical;

import dev.smart.medication.app.auth.security.AccessPolicy;
import dev.smart.medication.app.auth.security.CurrentUser;
import dev.smart.medication.app.auth.session.SessionStore;
import dev.smart.medication.app.common.AuditService;
import dev.smart.medication.app.reference.EgyptCareCatalog;
import dev.smart.medication.app.user.repository.UserRepository;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
public class DoctorApplications {
    public record Application(
            UUID id,
            UUID userId,
            String fullName,
            String email,
            String licenseNumber,
            String specialty,
            String hospitalName,
            String bio,
            String status,
            OffsetDateTime submittedAt,
            OffsetDateTime reviewedAt,
            String reviewReason,
            int revision) {}

    public record Submit(
            @NotBlank @Size(max = 255) String licenseNumber,
            @NotBlank @Size(max = 255) String specialty,
            @Size(max = 255) String hospitalName,
            @Size(max = 10000) String bio) {}

    public record Review(
            @NotBlank @Pattern(regexp = "approved|rejected") String decision,
            @NotBlank @Size(max = 1000) String reason,
            @jakarta.validation.constraints.NotNull @jakarta.validation.constraints.Min(0)
                    Integer revision) {}

    public record Reason(@NotBlank @Size(max = 1000) String reason) {}

    private static final RowMapper<Application> ROW =
            (row, number) ->
                    new Application(
                            row.getObject("id", UUID.class),
                            row.getObject("applicant_user_id", UUID.class),
                            row.getString("full_name"),
                            row.getString("email"),
                            row.getString("license_number"),
                            row.getString("specialty"),
                            row.getString("hospital_name"),
                            row.getString("bio"),
                            row.getString("status"),
                            row.getObject("submitted_at", OffsetDateTime.class),
                            row.getObject("reviewed_at", OffsetDateTime.class),
                            row.getString("review_reason"),
                            row.getInt("revision"));
    private static final String SELECT =
            "select a.*, u.full_name, u.email from doctor_applications a join users u on u.id ="
                    + " a.applicant_user_id ";
    private final JdbcTemplate jdbc;
    private final CurrentUser current;
    private final UserRepository users;
    private final SessionStore sessions;
    private final AuditService audit;
    private final EgyptCareCatalog catalog;

    public DoctorApplications(
            JdbcTemplate jdbc,
            CurrentUser current,
            UserRepository users,
            SessionStore sessions,
            AuditService audit, EgyptCareCatalog catalog) {
        this.jdbc = jdbc;
        this.current = current;
        this.users = users;
        this.sessions = sessions;
        this.audit = audit;
        this.catalog = catalog;
    }

    public Application own() {
        return jdbc.query(SELECT + "where a.applicant_user_id = ?", ROW, current.id()).stream()
                .findFirst()
                .orElseThrow(AccessPolicy::notFound);
    }

    @Transactional
    public Application submit(Submit request) {
        current.requireVerifiedEmail();
        CurrentUser.require(
                List.of("patient", "caregiver", "doctor_pending").contains(current.get().role()));
        var user = users.findLockedById(current.id()).orElseThrow(AccessPolicy::notFound);
        Long records =
                jdbc.queryForObject(
                        """
                        select (select count(*) from patient_profiles where user_id = ?)
                             + (select count(*) from prescriptions where patient_id = ?)
                             + (select count(*) from caregiver_relations where caregiver_user_id = ? or patient_user_id = ?)
                             + (select count(*) from smart_boxes where patient_id = ?)
                             + (select count(*) from doctor_patient_relations where patient_user_id = ?)
                             + (select count(*) from patient_visits where patient_id = ?)
                        """,
                        Long.class,
                        user.getId(),
                        user.getId(),
                        user.getId(),
                        user.getId(),
                        user.getId(),
                        user.getId(),
                        user.getId());
        if (records != null && records > 0 && !"doctor_pending".equals(user.getRole())) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Use a dedicated professional account without patient or caregiver records");
        }
        var existing =
                jdbc.queryForList(
                        "select status from doctor_applications where applicant_user_id = ? for"
                                + " update",
                        String.class,
                        user.getId());
        if (!existing.isEmpty() && "approved".equals(existing.getFirst())) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT, "The application is already approved");
        }
        jdbc.update(
                """
                insert into doctor_applications(id, applicant_user_id, license_number, specialty, hospital_name, bio)
                values (?, ?, ?, ?, ?, ?)
                on conflict (applicant_user_id) do update set license_number = excluded.license_number,
                    specialty = excluded.specialty, hospital_name = excluded.hospital_name, bio = excluded.bio,
                    status = 'pending', submitted_at = now(), reviewed_at = null, reviewed_by = null, review_reason = null, revision = doctor_applications.revision + 1
                """,
                UUID.randomUUID(),
                user.getId(),
                request.licenseNumber(),
                catalog.specialty(request.specialty()).en(),
                request.hospitalName(),
                request.bio());
        if (!"doctor_pending".equals(user.getRole())) {
            user.setRole("doctor_pending");
            user.invalidateCredentials();
            sessions.revokeAll(user.getId());
        }
        audit.record("DOCTOR_APPLICATION_SUBMITTED", user.getId(), user.getId(), Map.of());
        return own();
    }

    public List<Application> pending(int limit, int offset) {
        current.requireRole("admin");
        return jdbc.query(
                SELECT
                        + "where a.status = 'pending' order by a.submitted_at, a.id limit ? offset"
                        + " ?",
                ROW,
                limit,
                offset);
    }

    public dev.smart.medication.app.administration.PlatformAdministration.Page<Application> forAdministration(
            String status, String query, int limit, int offset) {
        current.requireRole("admin");
        if (!List.of("all", "pending", "approved", "rejected").contains(status))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid application status");
        String where = "where (?='all' or a.status=?) and (?='' or position(lower(?) in lower("
                + "u.full_name || ' ' || u.email || ' ' || a.license_number || ' ' || a.specialty))>0)";
        long total = jdbc.queryForObject("select count(*) from doctor_applications a join users u"
                + " on u.id=a.applicant_user_id " + where, Long.class, status, status, query, query);
        var rows = jdbc.query(SELECT + where + " order by a.submitted_at desc,a.id limit ? offset ?",
                ROW, status, status, query, query, limit, offset);
        return new dev.smart.medication.app.administration.PlatformAdministration.Page<>(rows, total, limit, offset);
    }

    @Transactional
    public Application review(UUID id, Review request) {
        current.requireRole("admin");
        UUID applicant =
                jdbc
                        .query(
                                "select applicant_user_id from doctor_applications where id = ?",
                                (row, number) -> row.getObject(1, UUID.class),
                                id)
                        .stream()
                        .findFirst()
                        .orElseThrow(AccessPolicy::notFound);
        var user = users.findLockedById(applicant).orElseThrow(AccessPolicy::notFound);
        var application =
                jdbc.query(SELECT + "where a.id = ? for update of a", ROW, id).stream()
                        .findFirst()
                        .orElseThrow(AccessPolicy::notFound);
        if (!"pending".equals(application.status())) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT, "This application has already been reviewed");
        }
        if (application.revision() != request.revision()) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT, "The application changed; reload it before reviewing");
        }
        if ("approved".equals(request.decision())
                && (application.licenseNumber().equals("verification-required")
                        || application.specialty().equals("verification-required"))) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "The applicant must submit their professional credentials");
        }
        if (!user.isActive())
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT, "The applicant account is inactive");
        if ("approved".equals(request.decision())) {
            jdbc.update(
                    """
                    insert into doctor_profiles(id, user_id, specialty, license_number, hospital_name, bio)
                    values (?, ?, ?, ?, ?, ?)
                    on conflict (user_id) do update set specialty = excluded.specialty,
                        license_number = excluded.license_number, hospital_name = excluded.hospital_name, bio = excluded.bio
                    """,
                    UUID.randomUUID(),
                    user.getId(),
                    application.specialty(),
                    application.licenseNumber(),
                    application.hospitalName(),
                    application.bio());
            user.setRole("doctor");
        }
        user.invalidateCredentials();
        sessions.revokeAll(user.getId());
        jdbc.update(
                "update doctor_applications set status = ?, reviewed_at = now(), reviewed_by = ?,"
                        + " review_reason = ?, revision = revision + 1 where id = ?",
                request.decision(),
                current.id(),
                request.reason(),
                id);
        audit.record(
                "DOCTOR_APPLICATION_" + request.decision().toUpperCase(java.util.Locale.ROOT),
                current.id(),
                user.getId(),
                Map.of("applicationId", id, "reason", request.reason()));
        return jdbc.query(SELECT + "where a.id = ?", ROW, id).getFirst();
    }

    @Transactional
    public void revokeApproval(UUID userId, Reason request) {
        current.requireRole("admin");
        var user = users.findLockedById(userId).orElseThrow(AccessPolicy::notFound);
        if (!"doctor".equals(user.getRole())) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT, "The account is not an approved doctor");
        }
        jdbc.update(
                "update doctor_applications set status = 'rejected', reviewed_at = now(),"
                        + " reviewed_by = ?, review_reason = ?, revision = revision + 1 where"
                        + " applicant_user_id = ?",
                current.id(),
                request.reason(),
                userId);
        jdbc.update(
                "update doctor_patient_relations set status = 'revoked', responded_at = now() where"
                        + " doctor_user_id = ? and status = 'accepted'",
                userId);
        user.setRole("doctor_pending");
        user.invalidateCredentials();
        sessions.revokeAll(userId);
        audit.record(
                "DOCTOR_APPROVAL_REVOKED",
                current.id(),
                userId,
                Map.of("reason", request.reason()));
    }
}
