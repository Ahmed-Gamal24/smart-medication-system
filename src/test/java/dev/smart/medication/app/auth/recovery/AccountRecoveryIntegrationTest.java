package dev.smart.medication.app.auth.recovery;

import static org.assertj.core.api.Assertions.*;

import dev.smart.medication.app.auth.security.AuthenticationRateLimitFilter;
import dev.smart.medication.app.auth.security.RateLimitExceeded;
import dev.smart.medication.app.auth.security.RateLimits;
import dev.smart.medication.app.auth.session.SessionService;
import dev.smart.medication.app.common.SecretCipher;
import dev.smart.medication.app.delivery.EmailDelivery;
import dev.smart.medication.app.delivery.EmailOutbox;
import dev.smart.medication.app.support.IsolatedPostgresDatabase;

import jakarta.mail.internet.MimeMessage;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mail.MailSendException;
import org.springframework.mail.javamail.JavaMailSenderImpl;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@IsolatedPostgresDatabase
class AccountRecoveryIntegrationTest {
    @LocalServerPort int port;
    @Autowired JdbcTemplate jdbc;
    @Autowired JsonMapper json;
    @Autowired SecretCipher cipher;
    @Autowired EmailOutbox outbox;
    @Autowired RateLimits limits;
    HttpClient client = HttpClient.newHttpClient();
    UUID user;
    String email;
    JsonNode auth;
    static final String PASSWORD = "RecoveryPassword123";

    record Email(UUID id, String body, String ciphertext) {}

    @BeforeEach
    void register() throws Exception {
        email = "recovery-" + UUID.randomUUID() + "@example.com";
        auth =
                call(
                        "/auth/register",
                        Map.of(
                                "fullName",
                                "Recovery Test",
                                "email",
                                email,
                                "password",
                                PASSWORD,
                                "role",
                                "patient",
                                "preferredLanguage",
                                "en"),
                        null,
                        201);
        user = UUID.fromString(auth.get("userId").asText());
    }

    @AfterEach
    void cleanup() {
        if (user != null) jdbc.update("delete from users where id = ?", user);
    }

    @Test
    void verificationIsEncryptedSingleUseAndUnverifiedAccountsCannotShare() throws Exception {
        assertThat(auth.get("emailVerified").asBoolean()).isFalse();
        call(
                "/api/doctor-applications",
                Map.of("licenseNumber", "L123", "specialty", "Cardiology"),
                access(),
                403);
        Email message = message("verify_email");
        String token = token(message);
        assertThat(message.ciphertext()).doesNotContain(token).doesNotContain("Verify your email");
        assertThat(
                        jdbc.queryForObject(
                                "select token_hash from account_action_tokens where user_id = ?",
                                String.class,
                                user))
                .isEqualTo(SessionService.hash(token));
        call("/auth/verify-email", Map.of("token", token), null, 204);
        assertThat(
                        jdbc.queryForObject(
                                "select email_verified from users where id = ?",
                                Boolean.class,
                                user))
                .isTrue();
        call("/auth/verify-email", Map.of("token", token), null, 400);
        var response =
                client.send(
                        HttpRequest.newBuilder(URI.create(base() + "/users/" + user))
                                .header("Authorization", "Bearer " + access())
                                .GET()
                                .build(),
                        HttpResponse.BodyHandlers.ofString());
        assertThat(json.readTree(response.body()).get("emailVerified").asBoolean()).isTrue();
    }

    @Test
    void resetIsGenericRevokesSessionsAndCannotBeReusedForAnotherPurpose() throws Exception {
        String originalVerification = token(message("verify_email"));
        JsonNode known = call("/auth/forgot-password", Map.of("email", email), null, 202);
        assertThat(
                        call(
                                "/auth/forgot-password",
                                Map.of("email", UUID.randomUUID() + "@example.com"),
                                null,
                                202))
                .isEqualTo(known);
        String token = token(message("reset_password"));
        call("/auth/verify-email", Map.of("token", token), null, 400);
        call(
                "/auth/reset-password",
                Map.of("token", token, "newPassword", "NewRecoveryPassword123"),
                null,
                204);
        call(
                "/auth/reset-password",
                Map.of("token", token, "newPassword", "AnotherPassword123"),
                null,
                400);
        call("/auth/refresh", Map.of("refreshToken", auth.get("refreshToken").asText()), null, 401);
        call("/auth/login", Map.of("email", email, "password", PASSWORD), null, 401);
        JsonNode loggedIn =
                call(
                        "/auth/login",
                        Map.of("email", email, "password", "NewRecoveryPassword123"),
                        null,
                        200);
        assertThat(loggedIn.get("emailVerified").asBoolean()).isTrue();
        call("/auth/verify-email", Map.of("token", originalVerification), null, 400);
    }

    @Test
    void expiredLinksAndResendFloodsAreRejected() throws Exception {
        String token = token(message("verify_email"));
        call("/auth/request-verification", Map.of("email", email), null, 202);
        assertThat(
                        jdbc.queryForObject(
                                "select count(*) from outbound_emails where user_id = ? and purpose"
                                        + " = 'verify_email'",
                                Integer.class,
                                user))
                .isEqualTo(1);
        jdbc.update(
                "update account_action_tokens set expires_at = now() - interval '1 second' where"
                        + " user_id = ?",
                user);
        call("/auth/verify-email", Map.of("token", token), null, 400);
        jdbc.update(
                "update account_action_tokens set created_at = now() - interval '2 minutes' where"
                        + " user_id = ?",
                user);
        call("/auth/request-verification", Map.of("email", email), null, 202);
        String replacement = token(message("verify_email"));
        assertThat(replacement).isNotEqualTo(token);
        call("/auth/verify-email", Map.of("token", replacement), null, 204);
    }

    @Test
    void emailChangeRequiresPasswordAndProofOfNewAddress() throws Exception {
        String next = UUID.randomUUID() + "@example.com";
        call(
                "/auth/change-email",
                Map.of("newEmail", next, "currentPassword", "incorrect"),
                access(),
                401);
        call(
                "/auth/change-email",
                Map.of("newEmail", next, "currentPassword", PASSWORD),
                access(),
                202);
        assertThat(jdbc.queryForObject("select email from users where id = ?", String.class, user))
                .isEqualTo(email);
        String token = token(message("change_email"));
        call(
                "/auth/reset-password",
                Map.of("token", token, "newPassword", "NewRecoveryPassword123"),
                null,
                400);
        call("/auth/confirm-email-change", Map.of("token", token), null, 204);
        assertThat(jdbc.queryForObject("select email from users where id = ?", String.class, user))
                .isEqualTo(next);
        call("/auth/refresh", Map.of("refreshToken", auth.get("refreshToken").asText()), null, 401);
    }

    @Test
    void browserPagesProtectTokensAndDoNotConsumeThemOnGet() throws Exception {
        var response =
                client.send(
                        HttpRequest.newBuilder(URI.create(base() + "/account/verify-email.html"))
                                .GET()
                                .build(),
                        HttpResponse.BodyHandlers.ofString());
        assertThat(response.statusCode()).isEqualTo(200);
        assertThat(response.headers().firstValue("Content-Security-Policy").orElseThrow())
                .contains("frame-ancestors 'none'");
        assertThat(response.headers().firstValue("Referrer-Policy").orElseThrow())
                .isEqualTo("no-referrer");
        assertThat(response.headers().firstValue("Cache-Control").orElseThrow())
                .contains("no-store");
        assertThat(
                        jdbc.queryForObject(
                                "select count(*) from account_action_tokens where user_id = ? and"
                                        + " consumed_at is null",
                                Integer.class,
                                user))
                .isEqualTo(1);
    }

    @Test
    void emailDeliveryRetriesWithoutLosingOrExposingTheOneTimeLink() throws Exception {
        Email original = message("verify_email");
        var sender =
                new JavaMailSenderImpl() {
                    int attempts;

                    @Override
                    public void send(MimeMessage message) {
                        if (++attempts == 1)
                            throw new MailSendException(
                                    "Simulated SMTP failure with private details");
                        try {
                            assertThat(message.getContent().toString()).contains(token(original));
                        } catch (Exception ex) {
                            throw new AssertionError(ex);
                        }
                    }
                };
        var delivery = new EmailDelivery(outbox, sender, "test@example.com");
        delivery.flush();
        assertThat(
                        jdbc.queryForObject(
                                "select state from outbound_emails where id = ?",
                                String.class,
                                original.id()))
                .isEqualTo("pending");
        assertThat(
                        jdbc.queryForObject(
                                "select error_code from outbound_emails where id = ?",
                                String.class,
                                original.id()))
                .isEqualTo("MailSendException");
        jdbc.update(
                "update outbound_emails set next_attempt_at = now() where id = ?", original.id());
        delivery.flush();
        assertThat(
                        jdbc.queryForObject(
                                "select state from outbound_emails where id = ?",
                                String.class,
                                original.id()))
                .isEqualTo("sent");
        assertThat(
                        jdbc.queryForObject(
                                "select body_ciphertext from outbound_emails where id = ?",
                                String.class,
                                original.id()))
                .isEmpty();
    }

    @Test
    void competingWorkersCannotClaimTheSameEmail() throws Exception {
        CountDownLatch start = new CountDownLatch(1);
        try (var pool = Executors.newVirtualThreadPerTaskExecutor()) {
            var one =
                    pool.submit(
                            () -> {
                                start.await();
                                return outbox.claim(1);
                            });
            var two =
                    pool.submit(
                            () -> {
                                start.await();
                                return outbox.claim(1);
                            });
            start.countDown();
            assertThat(one.get().size() + two.get().size()).isEqualTo(1);
        }
    }

    @Test
    void rateLimitsAreSharedAtomicAndIgnoreSpoofedForwardingHeaders() throws Exception {
        String key = UUID.randomUUID().toString();
        try {
            limits.consume("test", key, 2, Duration.ofMinutes(5));
            limits.consume("test", key, 2, Duration.ofMinutes(5));
            assertThatThrownBy(() -> limits.consume("test", key, 2, Duration.ofMinutes(5)))
                    .isInstanceOf(RateLimitExceeded.class);
            var filter = new AuthenticationRateLimitFilter(limits, true, 1);
            for (int i = 0; i < 2; i++) {
                var request = new MockHttpServletRequest("POST", "/auth/login");
                request.setServletPath("/auth/login");
                request.setRemoteAddr(key);
                request.addHeader("X-Forwarded-For", "attacker-" + i);
                var response = new MockHttpServletResponse();
                filter.doFilter(
                        request,
                        response,
                        (req, res) ->
                                ((jakarta.servlet.http.HttpServletResponse) res).setStatus(204));
                assertThat(response.getStatus()).isEqualTo(i == 0 ? 204 : 429);
                if (i > 0)
                    assertThat(Long.parseLong(response.getHeader("Retry-After"))).isPositive();
            }
        } finally {
            limits.clear("test", key);
            limits.clear("auth-ip", key);
        }
    }

    @Test
    void mailboxConfirmedDeletionErasesTheAccountAndRevokesCredentials() throws Exception {
        JsonNode known = call("/auth/request-account-deletion", Map.of("email", email), null, 202);
        assertThat(
                        call(
                                "/auth/request-account-deletion",
                                Map.of("email", UUID.randomUUID() + "@example.com"),
                                null,
                                202))
                .isEqualTo(known);
        String token = token(message("delete_account"));
        call("/auth/verify-email", Map.of("token", token), null, 400);
        call("/auth/confirm-account-deletion", Map.of("token", token), null, 204);
        assertThat(
                        jdbc.queryForObject(
                                "select count(*) from users where id=?", Integer.class, user))
                .isZero();
        call("/auth/refresh", Map.of("refreshToken", auth.get("refreshToken").asText()), null, 401);
        call("/auth/confirm-account-deletion", Map.of("token", token), null, 400);
    }

    @Test
    void theLastAdministratorCannotAccidentallyEraseOperatorAccess() throws Exception {
        jdbc.update("update users set role='admin' where id=?", user);
        call("/auth/request-account-deletion", Map.of("email", email), null, 202);
        call(
                "/auth/confirm-account-deletion",
                Map.of("token", token(message("delete_account"))),
                null,
                409);
        assertThat(
                        jdbc.queryForObject(
                                "select is_active from users where id=?", Boolean.class, user))
                .isTrue();
    }

    private String access() {
        return auth.get("accessToken").asText();
    }

    private String base() {
        return "http://127.0.0.1:" + port;
    }

    private String token(Email message) {
        return message.body().split("#token=")[1].split("&")[0];
    }

    private Email message(String purpose) {
        return jdbc.query(
                        "select id, body_ciphertext from outbound_emails where user_id = ? and"
                                + " purpose = ? order by created_at desc limit 1",
                        (row, number) -> {
                            UUID id = row.getObject("id", UUID.class);
                            String body = row.getString("body_ciphertext");
                            return new Email(id, cipher.decrypt(body, id), body);
                        },
                        user,
                        purpose)
                .getFirst();
    }

    private JsonNode call(String path, Object body, String token, int expected) throws Exception {
        var request =
                HttpRequest.newBuilder(URI.create(base() + path))
                        .header("Content-Type", "application/json");
        if (token != null) request.header("Authorization", "Bearer " + token);
        var response =
                client.send(
                        request.POST(
                                        HttpRequest.BodyPublishers.ofString(
                                                json.writeValueAsString(body)))
                                .build(),
                        HttpResponse.BodyHandlers.ofString());
        assertThat(response.statusCode()).as(path + ": " + response.body()).isEqualTo(expected);
        return response.body().isBlank() ? json.nullNode() : json.readTree(response.body());
    }
}
