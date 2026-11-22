package dev.smart.medication.app.clinical;

import dev.smart.medication.app.auth.security.AccessPolicy;
import dev.smart.medication.app.auth.security.CurrentUser;
import dev.smart.medication.app.common.AuditService;
import dev.smart.medication.app.user.repository.UserRepository;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

@Service
public class DoctorPatientRelations {
    public record Request(@NotNull UUID patientId) {}

    public record Respond(@NotBlank @Pattern(regexp = "accepted|rejected|revoked") String status) {}

    public record Relation(
            UUID id,
            UUID doctorId,
            UUID patientId,
            String doctorName,
            String patientName,
            String status,
            OffsetDateTime requestedAt,
            OffsetDateTime respondedAt) {}

    private static final String SELECT =
            """
            select r.*, d.full_name as doctor_name, p.full_name as patient_name
            from doctor_patient_relations r join users d on d.id = r.doctor_user_id
            join users p on p.id = r.patient_user_id
            """;
    private static final RowMapper<Relation> ROW =
            (row, number) ->
                    new Relation(
                            row.getObject("id", UUID.class),
                            row.getObject("doctor_user_id", UUID.class),
                            row.getObject("patient_user_id", UUID.class),
                            row.getString("doctor_name"),
                            row.getString("patient_name"),
                            row.getString("status"),
                            row.getObject("requested_at", OffsetDateTime.class),
                            row.getObject("responded_at", OffsetDateTime.class));
    private final JdbcTemplate jdbc;
    private final CurrentUser current;
    private final UserRepository users;
    private final AuditService audit;

    public DoctorPatientRelations(
            JdbcTemplate jdbc, CurrentUser current, UserRepository users, AuditService audit) {
        this.jdbc = jdbc;
        this.current = current;
        this.users = users;
        this.audit = audit;
    }

    public boolean accepted(UUID doctor, UUID patient) {
        return Boolean.TRUE.equals(
                jdbc.queryForObject(
                        """
                        select exists(select 1 from doctor_patient_relations r
                            join users u on u.id = r.doctor_user_id
                            where r.doctor_user_id = ? and r.patient_user_id = ?
                              and r.status = 'accepted' and u.role = 'doctor' and u.is_active)
                        """,
                        Boolean.class,
                        doctor,
                        patient));
    }

    public List<UUID> patientsForDoctor(UUID doctor) {
        return jdbc.query(
                "select patient_user_id from doctor_patient_relations where doctor_user_id = ? and"
                        + " status = 'accepted'",
                (row, number) -> row.getObject(1, UUID.class),
                doctor);
    }

    public List<Relation> own(String query, String status) {
        var page = dev.smart.medication.app.common.ListWindow.request();
        String search = query == null ? "" : query.strip();
        if (search.length() > 120
                || (status != null
                        && !Set.of("accepted", "pending", "rejected", "revoked").contains(status)))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid patient search");
        List<Object> args = new java.util.ArrayList<>();
        String where;
        if (!search.isEmpty() || status != null) {
            current.requireVerifiedEmail();
            current.requireRole("doctor");
            where = " where r.doctor_user_id = ?";
            args.add(current.id());
            if (status != null) {
                where += " and r.status = ?";
                args.add(status);
            }
            if (!search.isEmpty()) {
                // Filter before pagination; a pending/revoked patient's name must never be
                // searchable.
                where +=
                        " and r.status = 'accepted' and lower(p.full_name) like lower(?) escape"
                                + " '\\'";
                args.add(
                        "%"
                                + search.replace("\\", "\\\\")
                                        .replace("%", "\\%")
                                        .replace("_", "\\_")
                                + "%");
            }
        } else {
            where = " where (r.doctor_user_id = ? or r.patient_user_id = ?)";
            args.add(current.id());
            args.add(current.id());
        }
        args.add(page.getPageSize());
        args.add(page.getOffset());
        return jdbc
                .query(
                        SELECT + where + " order by" + " r.requested_at desc,r.id limit ? offset ?",
                        ROW,
                        args.toArray())
                .stream()
                .map(this::visible)
                .toList();
    }

    private Relation visible(Relation relation) {
        if (current.id().equals(relation.patientId())
                || ("accepted".equals(relation.status())
                        && current.hasRole("doctor")
                        && current.get().emailVerified())) {
            return relation;
        }
        return new Relation(
                relation.id(),
                relation.doctorId(),
                relation.patientId(),
                relation.doctorName(),
                "",
                relation.status(),
                relation.requestedAt(),
                relation.respondedAt());
    }

    public record PendingRequests(long count, UUID latestId) {}

    @Transactional(readOnly = true)
    public PendingRequests pendingRequests() {
        current.requireRole("patient");
        var rows =
                jdbc.query(
                        "select r.id,count(*) over() as total from doctor_patient_relations r join"
                                + " users d on d.id=r.doctor_user_id where r.patient_user_id=? and"
                                + " r.status='pending' and d.role='doctor' and d.is_active order by"
                                + " r.requested_at desc,r.id limit 1",
                        (row, n) ->
                                new PendingRequests(
                                        row.getLong("total"), row.getObject("id", UUID.class)),
                        current.id());
        return rows.isEmpty() ? new PendingRequests(0, null) : rows.getFirst();
    }

    public Relation one(UUID id) {
        var relation =
                jdbc.query(SELECT + " where r.id=?", ROW, id).stream()
                        .findFirst()
                        .orElseThrow(AccessPolicy::notFound);
        if (!current.id().equals(relation.patientId()) && !current.id().equals(relation.doctorId()))
            throw AccessPolicy.notFound();
        return visible(relation);
    }

    @Transactional
    public Relation request(Request request) {
        current.requireVerifiedEmail();
        current.requireRole("doctor");
        var patient = users.findLockedById(request.patientId()).orElseThrow(AccessPolicy::notFound);
        if (!patient.isActive() || !"patient".equals(patient.getRole())) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "An active patient account is required");
        }
        var prior =
                jdbc.query(
                        SELECT
                                + " where r.doctor_user_id = ? and r.patient_user_id = ? for update"
                                + " of r",
                        ROW,
                        current.id(),
                        request.patientId());
        if (!prior.isEmpty() && Set.of("pending", "accepted").contains(prior.getFirst().status())) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT, "A request or accepted relationship already exists");
        }
        if (!prior.isEmpty()
                && prior.getFirst().requestedAt().isAfter(OffsetDateTime.now().minusDays(1))) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT, "Wait one day before sending another request");
        }
        UUID id = prior.isEmpty() ? UUID.randomUUID() : prior.getFirst().id();
        jdbc.update(
                """
insert into doctor_patient_relations(id, doctor_user_id, patient_user_id) values (?, ?, ?)
on conflict (doctor_user_id, patient_user_id) do update
    set status = 'pending', requested_at = now(), responded_at = null
""",
                id,
                current.id(),
                request.patientId());
        jdbc.update(
                """
insert into notifications(id,user_id,type,title,body,message,doctor_relation_id,relation_requested_at,created_at,sent_at)
select gen_random_uuid(),r.patient_user_id,'doctor_request',
  case when u.preferred_language='ar' then 'طلب مشاركة من طبيب' else 'Doctor access request' end,
  case when u.preferred_language='ar' then 'لديك طلب جديد. راجع هوية الطبيب ثم اقبل أو ارفض مشاركة سجلك.'
    else 'You have a new request. Review the doctor before accepting or declining record sharing.' end,
  case when u.preferred_language='ar' then 'لديك طلب مشاركة جديد من طبيب.' else 'You have a new doctor access request.' end,
  r.id,r.requested_at,now(),now()
from doctor_patient_relations r join users u on u.id=r.patient_user_id where r.id=?
""",
                id);
        audit.record(
                "DOCTOR_PATIENT_REQUESTED",
                current.id(),
                request.patientId(),
                Map.of("relationId", id));
        return visible(jdbc.query(SELECT + " where r.id = ?", ROW, id).getFirst());
    }

    @Transactional
    public Relation respond(UUID id, Respond request) {
        if ("accepted".equals(request.status())) current.requireVerifiedEmail();
        current.requireRole("patient");
        users.findLockedById(current.id()).orElseThrow(AccessPolicy::notFound);
        var relation =
                jdbc.query(SELECT + " where r.id = ? for update of r", ROW, id).stream()
                        .findFirst()
                        .orElseThrow(AccessPolicy::notFound);
        current.requireSelf(relation.patientId());
        boolean valid =
                ("pending".equals(relation.status())
                                && Set.of("accepted", "rejected").contains(request.status()))
                        || ("accepted".equals(relation.status())
                                && "revoked".equals(request.status()));
        if (!valid)
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT, "Invalid relationship transition");
        if ("accepted".equals(request.status())) {
            boolean approved =
                    Boolean.TRUE.equals(
                            jdbc.queryForObject(
                                    "select exists(select 1 from users where id = ? and role ="
                                            + " 'doctor' and is_active)",
                                    Boolean.class,
                                    relation.doctorId()));
            if (!approved)
                throw new ResponseStatusException(
                        HttpStatus.CONFLICT, "The doctor is not currently approved");
        }
        jdbc.update(
                "update doctor_patient_relations set status = ?, responded_at = now() where id = ?",
                request.status(),
                id);
        jdbc.update(
                "update notifications set is_read=true,read_at=coalesce(read_at,now())"
                        + " where doctor_relation_id=? and type='doctor_request'",
                id);
        audit.record(
                "DOCTOR_PATIENT_" + request.status().toUpperCase(java.util.Locale.ROOT),
                current.id(),
                current.id(),
                Map.of("relationId", id, "doctorId", relation.doctorId()));
        return visible(jdbc.query(SELECT + " where r.id = ?", ROW, id).getFirst());
    }
}
