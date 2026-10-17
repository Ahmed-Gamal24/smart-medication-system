package dev.smart.medication.app.delivery;

import dev.smart.medication.app.common.SecretCipher;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

@Service
public class EmailOutbox {
    public record Email(
            UUID id, UUID leaseId, String recipient, String subject, String body, int attempt) {}

    private final JdbcTemplate jdbc;
    private final SecretCipher cipher;

    public EmailOutbox(JdbcTemplate jdbc, SecretCipher cipher) {
        this.jdbc = jdbc;
        this.cipher = cipher;
    }

    public void enqueue(
            UUID userId, String purpose, String recipient, String subject, String body) {
        UUID id = UUID.randomUUID();
        jdbc.update(
                "insert into outbound_emails(id, user_id, purpose, recipient, subject,"
                        + " body_ciphertext) values (?, ?, ?, ?, ?, ?)",
                id,
                userId,
                purpose,
                recipient,
                subject,
                cipher.encrypt(body, id));
    }

    public void cancel(UUID userId, String purpose) {
        jdbc.update(
                "update outbound_emails set state = 'cancelled', body_ciphertext = '' where user_id"
                        + " = ? and purpose = ? and state in ('pending', 'sending')",
                userId,
                purpose);
    }

    @Transactional
    public List<Email> claim(int batchSize) {
        jdbc.update(
                "update outbound_emails set state = 'failed', error_code = 'LeaseExpired' where"
                        + " state = 'sending' and locked_until < now() and attempts >= 5");
        UUID lease = UUID.randomUUID();
        return jdbc.query(
                """
                update outbound_emails set state = 'sending', attempts = attempts + 1,
                    lease_id = ?, locked_until = now() + interval '5 minutes'
                where id in (
                    select id from outbound_emails
                    where ((state = 'pending' and next_attempt_at <= now())
                        or (state = 'sending' and locked_until < now())) and attempts < 5
                    order by created_at for update skip locked limit ?
                ) returning *
                """,
                (row, number) ->
                        new Email(
                                row.getObject("id", UUID.class),
                                lease,
                                row.getString("recipient"),
                                row.getString("subject"),
                                row.getString("body_ciphertext"),
                                row.getInt("attempts")),
                lease,
                batchSize);
    }

    public String plaintext(Email email) {
        return cipher.decrypt(email.body(), email.id());
    }

    public void sent(Email email) {
        jdbc.update(
                "update outbound_emails set state = 'sent', sent_at = now(), body_ciphertext = '',"
                    + " locked_until = null where id = ? and lease_id = ? and state = 'sending'",
                email.id(),
                email.leaseId());
    }

    public void failed(Email email, Exception error) {
        long delay = Math.min(600, 5L << Math.min(email.attempt() - 1, 7));
        jdbc.update(
                """
                update outbound_emails set state = ?, next_attempt_at = ?, locked_until = null, error_code = ?
                where id = ? and lease_id = ? and state = 'sending'
                """,
                email.attempt() >= 5 ? "failed" : "pending",
                OffsetDateTime.now().plusSeconds(delay),
                error.getClass().getSimpleName(),
                email.id(),
                email.leaseId());
    }
}
