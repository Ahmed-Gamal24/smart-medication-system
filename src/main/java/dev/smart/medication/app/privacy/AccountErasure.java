package dev.smart.medication.app.privacy;

import dev.smart.medication.app.common.AuditService;
import dev.smart.medication.app.user.entity.User;

import jakarta.persistence.EntityManager;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.Map;
import java.util.UUID;

@Service
public class AccountErasure {
    private final JdbcTemplate jdbc;
    private final PasswordEncoder passwords;
    private final AuditService audit;
    private final EntityManager entities;

    public AccountErasure(
            JdbcTemplate jdbc,
            PasswordEncoder passwords,
            AuditService audit,
            EntityManager entities) {
        this.jdbc = jdbc;
        this.passwords = passwords;
        this.audit = audit;
        this.entities = entities;
    }

    /** Called only after consuming a one-time mailbox proof with the user row locked. */
    @Transactional(propagation = Propagation.MANDATORY)
    public void erase(User user) {
        UUID id = user.getId();
        if ("admin".equals(user.getRole())
                && jdbc.queryForObject(
                                "select count(*) from users where role='admin' and is_active and"
                                        + " id<>?",
                                Integer.class,
                                id)
                        == 0)
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Provision another administrator before deleting the last administrator");
        entities.detach(user);
        jdbc.queryForObject(
                "select pg_advisory_xact_lock(hashtextextended(?,0))",
                Object.class,
                "dose-plan:" + id);
        jdbc.update(
                "delete from notifications where id in (select e.notification_id from"
                    + " dose_notification_events e join dose_occurrences o on o.id=e.occurrence_id"
                    + " where o.patient_id=?)",
                id);
        jdbc.update("delete from dose_occurrences where patient_id=?", id);
        jdbc.update(
                "delete from dose_records where patient_id=? or medication_id in (select m.id from"
                        + " medications m join prescriptions p on p.id=m.prescription_id where"
                        + " p.patient_id=?)",
                id,
                id);
        // Remove the three legacy, unmapped tables in FK order too.
        jdbc.update(
                """
                delete from compartment_doses where dose_id in
                  (select d.id from doses d join medications m on m.id=d.medication_id join prescriptions p on p.id=m.prescription_id where p.patient_id=?)
                or compartment_id in
                  (select c.id from compartments c left join smart_boxes b on b.id=c.smart_box_id
                    left join medications m on m.id=c.medication_id left join prescriptions p on p.id=m.prescription_id where b.patient_id=? or p.patient_id=?)
                """,
                id,
                id,
                id);
        jdbc.update(
                "delete from doses where medication_id in (select m.id from medications m join"
                        + " prescriptions p on p.id=m.prescription_id where p.patient_id=?)",
                id);
        jdbc.update("update doses set recorded_by=null where recorded_by=?", id);
        jdbc.update(
                """
                delete from compartments where smart_box_id in(select id from smart_boxes where patient_id=?)
                  or medication_id in(select m.id from medications m join prescriptions p on p.id=m.prescription_id where p.patient_id=?)
                """,
                id,
                id);
        jdbc.update(
                "delete from adherence_reports where patient_id=? or prescription_id in(select id"
                        + " from prescriptions where patient_id=?)",
                id,
                id);
        jdbc.update("delete from patient_visits where patient_id=?", id);
        jdbc.update("delete from prescriptions where patient_id=?", id);
        jdbc.update("delete from smart_boxes where patient_id=?", id);
        for (String table :
                new String[] {
                    "auth_sessions",
                    "account_action_tokens",
                    "outbound_emails",
                    "user_devices",
                    "notifications",
                    "patient_profiles",
                    "doctor_profiles"
                }) jdbc.update("delete from " + table + " where user_id=?", id);
        jdbc.update("delete from treatment_commands where doctor_id=?", id);
        jdbc.update("delete from doctor_applications where applicant_user_id=?", id);
        jdbc.update(
                "delete from caregiver_relations where caregiver_user_id=? or patient_user_id=?",
                id,
                id);
        jdbc.update(
                "delete from doctor_patient_relations where doctor_user_id=? or patient_user_id=?",
                id,
                id);
        boolean retained =
                Boolean.TRUE.equals(
                        jdbc.queryForObject(
                                "select exists(select 1 from prescriptions where doctor_id=?)",
                                Boolean.class,
                                id));
        if (retained) {
            jdbc.update("update treatment_versions set snapshot=jsonb_set(snapshot,'{doctorName}',to_jsonb('Deleted clinician'::text)) where snapshot->>'doctorId'=?", id.toString());
            // Other patients retain their treatment. Remove the former clinician's account/profile
            // identity.
            jdbc.update(
                    """
                    update users set full_name='Deleted clinician',email=?,phone=null,profile_picture_url=null,
                      password_hash=?,role='doctor_pending',is_active=false,email_verified=false,
                      security_version=security_version+1,preferred_language='en',updated_at=now() where id=?
                    """,
                    "deleted-" + id + "@invalid.example",
                    passwords.encode(UUID.randomUUID().toString()),
                    id);
        } else jdbc.update("delete from users where id=?", id);
        audit.record("ACCOUNT_ERASED", id, id, Map.of("clinicalAuthorReferenceRetained", retained));
    }
}
