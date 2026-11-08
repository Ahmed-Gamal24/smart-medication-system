package dev.smart.medication.app.operations;

import static org.assertj.core.api.Assertions.*;

import dev.smart.medication.app.common.SecretCipher;
import dev.smart.medication.app.support.IsolatedPostgresDatabase;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.*;

@SpringBootTest
@IsolatedPostgresDatabase
class EncryptionKeyMaintenanceIntegrationTest {
    @Autowired JdbcTemplate jdbc;
    @Autowired PlatformTransactionManager transactions;
    @Autowired SecretCipher original;

    @Test
    void rewrappingDeliverySecretsPreservesRowsAndAllowsRetirementOfTheOldKey() {
        UUID user = UUID.randomUUID(),
                session = UUID.randomUUID(),
                email = UUID.randomUUID(),
                registration = UUID.randomUUID();
        byte[] replacement = new byte[32];
        new java.security.SecureRandom().nextBytes(replacement);
        String next = Base64.getEncoder().encodeToString(replacement);
        var rotating = new SecretCipher(next, "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=");
        new TransactionTemplate(transactions)
                .executeWithoutResult(
                        tx -> {
                            try {
                                jdbc.update(
                                        "insert into users(id,full_name,email,password_hash,role)"
                                            + " values(?,'Rotation test',?,'unused','patient')",
                                        user,
                                        user + "@example.com");
                                jdbc.update(
                                        "insert into"
                                            + " auth_sessions(id,user_id,security_version,created_at,expires_at)"
                                            + " values(?,?,0,now(),now()+interval '1 day')",
                                        session,
                                        user);
                                jdbc.update(
                                        "insert into"
                                            + " outbound_emails(id,user_id,purpose,recipient,subject,body_ciphertext)"
                                            + " values(?,?,'verify_email',?,'Rotation test',?)",
                                        email,
                                        user,
                                        user + "@example.com",
                                        original.encrypt("one-use-email-link", email));
                                jdbc.update(
                                        "insert into"
                                            + " push_registrations(id,user_id,session_id,token_hash,token_ciphertext,platform)"
                                            + " values(?,?,?,?,?,'android')",
                                        registration,
                                        user,
                                        session,
                                        dev.smart.medication.app.auth.session.SessionService.hash(
                                                registration.toString()),
                                        original.encrypt("opaque-push-token", registration));
                                new EncryptionKeyMaintenance(jdbc, rotating).rewrap();
                                var retired = new SecretCipher(next, "");
                                assertThat(
                                                retired.decrypt(
                                                        jdbc.queryForObject(
                                                                "select body_ciphertext from"
                                                                    + " outbound_emails where id=?",
                                                                String.class,
                                                                email),
                                                        email))
                                        .isEqualTo("one-use-email-link");
                                assertThat(
                                                retired.decrypt(
                                                        jdbc.queryForObject(
                                                                "select token_ciphertext from"
                                                                    + " push_registrations where"
                                                                    + " id=?",
                                                                String.class,
                                                                registration),
                                                        registration))
                                        .isEqualTo("opaque-push-token");
                                assertThat(
                                                jdbc.queryForObject(
                                                        "select state from outbound_emails where"
                                                            + " id=?",
                                                        String.class,
                                                        email))
                                        .isEqualTo("pending");
                                assertThat(
                                                jdbc.queryForObject(
                                                        "select session_id from push_registrations"
                                                            + " where id=?",
                                                        UUID.class,
                                                        registration))
                                        .isEqualTo(session);
                                new EncryptionKeyMaintenance(jdbc, rotating).rewrap();
                            } finally {
                                tx.setRollbackOnly();
                            }
                        });
    }
}
