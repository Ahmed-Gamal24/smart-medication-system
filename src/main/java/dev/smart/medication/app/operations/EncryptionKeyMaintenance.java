package dev.smart.medication.app.operations;

import dev.smart.medication.app.common.SecretCipher;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

/** Rewraps durable delivery secrets under the active key in bounded, locked batches. */
@Component
@ConditionalOnProperty(
        name = {"app.jobs.enabled", "app.security.key-rewrap-enabled"},
        havingValue = "true")
public class EncryptionKeyMaintenance {
    private final JdbcTemplate jdbc;
    private final SecretCipher cipher;

    public EncryptionKeyMaintenance(JdbcTemplate jdbc, SecretCipher cipher) {
        this.jdbc = jdbc;
        this.cipher = cipher;
    }

    @Scheduled(
            fixedDelayString = "${app.encryption.poll-interval:60000}",
            initialDelayString = "${app.encryption.initial-delay:90000}")
    @Transactional
    public void rewrap() {
        rewrap("outbound_emails", "body_ciphertext");
        rewrap("push_registrations", "token_ciphertext");
    }

    private void rewrap(String table, String column) {
        // Table and column names are internal constants; no client input reaches SQL identifiers.
        String prefix = cipher.envelopePrefix();
        var values =
                jdbc.query(
                        "select id,"
                                + column
                                + " from "
                                + table
                                + " where "
                                + column
                                + "<>'' and "
                                + column
                                + " not like ? order by id limit 100 for update skip locked",
                        (row, n) -> new Value(row.getObject(1, UUID.class), row.getString(2)),
                        prefix + "%");
        for (var value : values)
            jdbc.update(
                    "update " + table + " set " + column + "=? where id=?",
                    cipher.encrypt(cipher.decrypt(value.envelope(), value.id()), value.id()),
                    value.id());
    }

    record Value(UUID id, String envelope) {}
}
