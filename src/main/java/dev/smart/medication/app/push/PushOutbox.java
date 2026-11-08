package dev.smart.medication.app.push;

import dev.smart.medication.app.common.SecretCipher;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.util.*;

@Service
public class PushOutbox {
    public record Job(
            UUID id,
            UUID lease,
            UUID registration,
            UUID notification,
            String ticket,
            int attempts,
            int receiptAttempts,
            boolean receipt) {}

    public record Target(String token, String language) {}

    private final JdbcTemplate jdbc;
    private final SecretCipher cipher;

    public PushOutbox(JdbcTemplate jdbc, SecretCipher cipher) {
        this.jdbc = jdbc;
        this.cipher = cipher;
    }

    @Transactional
    public void enqueue() {
        jdbc.update(
                """
                insert into push_jobs(id,notification_id,registration_id,expires_at)
                select gen_random_uuid(),n.id,r.id,
                  least(n.created_at+case when n.type='reminder' then interval '2 hours' else interval '24 hours' end,
                    coalesce(o.scheduled_at+interval '24 hours',n.created_at+interval '24 hours'))
                from notifications n join push_registrations r on r.user_id=n.user_id and r.is_active
                  left join dose_notification_events e on e.notification_id=n.id left join dose_occurrences o on o.id=e.occurrence_id
                where n.created_at>=r.bound_at and n.created_at>now()-interval '1 day'
                  and not n.is_read and not exists(select 1 from push_jobs j where j.notification_id=n.id and j.registration_id=r.id)
                order by n.created_at limit 200
                on conflict(notification_id,registration_id) do nothing
                """);
        jdbc.update(
                "update push_jobs set state='cancelled',error_code='Expired' where"
                    + " expires_at<=now() and state not in('sent','failed','cancelled')");
        jdbc.update(
                "update push_jobs set state='failed',error_code='LeaseExpired' where"
                    + " state='sending' and locked_until<now() and attempts>=8");
    }

    @Transactional
    public List<Job> claim(boolean receipts) {
        UUID lease = UUID.randomUUID();
        String waiting = receipts ? "awaiting_receipt" : "pending",
                working = receipts ? "checking_receipt" : "sending";
        return jdbc.query(
                """
                update push_jobs set state=?,lease_id=?,locked_until=now()+interval '3 minutes',
                  attempts=attempts+?,receipt_attempts=receipt_attempts+?
                where id in(select id from push_jobs where ((state=? and next_attempt_at<=now())
                  or(state=? and locked_until<now())) and expires_at>now() and attempts<9 and receipt_attempts<36
                  order by next_attempt_at for update skip locked limit 10) returning *
                """,
                (row, n) ->
                        new Job(
                                row.getObject("id", UUID.class),
                                lease,
                                row.getObject("registration_id", UUID.class),
                                row.getObject("notification_id", UUID.class),
                                row.getString("ticket_id"),
                                row.getInt("attempts"),
                                row.getInt("receipt_attempts"),
                                receipts),
                working,
                lease,
                receipts ? 0 : 1,
                receipts ? 1 : 0,
                waiting,
                working);
    }

    /**
     * Recheck identity, session, medical status and current consent immediately before
     * transmission.
     */
    public Optional<Target> eligibleToken(Job job) {
        return jdbc
                .query(
                        """
                        select r.token_ciphertext,r.id,u.preferred_language from push_jobs j
                          join push_registrations r on r.id=j.registration_id
                          join notifications n on n.id=j.notification_id and n.user_id=r.user_id
                          join users u on u.id=r.user_id and u.is_active and u.email_verified
                          join auth_sessions s on s.id=r.session_id and s.revoked_at is null and s.expires_at>now() and s.security_version=u.security_version
                          left join dose_notification_events e on e.notification_id=n.id
                          left join dose_occurrences o on o.id=e.occurrence_id
                          left join prescriptions p on p.id=o.prescription_id
                        where j.id=? and j.lease_id=? and not n.is_read and r.is_active and j.expires_at>now()
                          and (e.occurrence_id is null or (p.reminders_enabled and (
                            (n.type='reminder' and o.patient_id=n.user_id and o.status='pending') or
                            (n.type='missed_dose' and o.patient_id=n.user_id and o.status='missed') or
                            (n.type='caregiver_alert' and o.status='missed' and exists(
                                select 1 from caregiver_relations c where c.patient_user_id=o.patient_id
                                  and c.caregiver_user_id=n.user_id and c.status='accepted' and c.can_receive_alerts)))))
                        """,
                        (row, n) ->
                                new Target(
                                        cipher.decrypt(
                                                row.getString(1), row.getObject(2, UUID.class)),
                                        row.getString(3)),
                        job.id(),
                        job.lease())
                .stream()
                .findFirst();
    }

    public void cancel(Job job) {
        updateState(job, "cancelled", "NoLongerEligible");
    }

    public void result(Job job, ExpoPushTransport.Result result) {
        if (result.ok()) {
            if (job.receipt()) updateState(job, "sent", null);
            else
                jdbc.update(
                        "update push_jobs set"
                            + " state='awaiting_receipt',ticket_id=?,accepted_at=now(),next_attempt_at=now()+interval"
                            + " '15 minutes',locked_until=null where id=? and lease_id=?",
                        result.ticket(),
                        job.id(),
                        job.lease());
            return;
        }
        if ("DeviceNotRegistered".equals(result.error()))
            jdbc.update(
                    "update push_registrations set is_active=false where id=?", job.registration());
        int attempts = job.receipt() ? job.receiptAttempts() : job.attempts();
        if (result.retry() && attempts < (job.receipt() ? 36 : 8)) {
            long delay = job.receipt() ? 300 : Math.min(600, 5L << Math.min(attempts - 1, 8));
            jdbc.update(
                    "update push_jobs set state=?,error_code=?,next_attempt_at=?,locked_until=null"
                        + " where id=? and lease_id=?",
                    job.receipt() ? "awaiting_receipt" : "pending",
                    result.error(),
                    OffsetDateTime.now().plusSeconds(delay),
                    job.id(),
                    job.lease());
        } else updateState(job, "failed", result.error());
    }

    private void updateState(Job job, String state, String error) {
        jdbc.update(
                "update push_jobs set state=?,error_code=?,locked_until=null where id=? and"
                    + " lease_id=?",
                state,
                error,
                job.id(),
                job.lease());
    }
}
