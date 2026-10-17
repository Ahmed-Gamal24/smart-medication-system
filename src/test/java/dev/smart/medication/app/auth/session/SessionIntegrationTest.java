package dev.smart.medication.app.auth.session;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;

import dev.smart.medication.app.support.IsolatedPostgresDatabase;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.oauth2.jwt.JwtDecoder;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@IsolatedPostgresDatabase
class SessionIntegrationTest {
    @LocalServerPort private int port;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private JsonMapper json;
    @Autowired private JwtDecoder decoder;
    @Autowired private dev.smart.medication.app.common.SecretCipher cipher;
    private final HttpClient client = HttpClient.newHttpClient();
    private UUID userId;
    private String email;
    private JsonNode initial;
    private static final String PASSWORD = "SessionPassword123";

    record Result(int status, JsonNode body) {}

    @BeforeEach
    void registerIsolatedAccount() throws Exception {
        email = "sessions-" + UUID.randomUUID() + "@example.com";
        initial =
                call(
                                "POST",
                                "/auth/register",
                                Map.of(
                                        "fullName",
                                        "Session Test",
                                        "email",
                                        email,
                                        "password",
                                        PASSWORD,
                                        "role",
                                        "patient",
                                        "preferredLanguage",
                                        "en"),
                                null,
                                201)
                        .body();
        userId = UUID.fromString(initial.get("userId").asText());
    }

    @AfterEach
    void cleanup() {
        if (userId != null) jdbc.update("delete from users where id = ?", userId);
    }

    @Test
    void accessIsShortLivedAndRefreshSecretsAreStoredOnlyAsHashes() {
        var jwt = decoder.decode(access(initial));
        assertThat(Duration.between(jwt.getIssuedAt(), jwt.getExpiresAt()))
                .isLessThanOrEqualTo(Duration.ofMinutes(15));
        assertThat(initial.get("expiresIn").asLong()).isBetween(899L, 900L);
        String stored =
                jdbc.queryForObject(
                        "select token_hash from refresh_tokens where session_id = ?",
                        String.class,
                        UUID.fromString(jwt.getClaimAsString("sid")));
        assertThat(stored)
                .isEqualTo(SessionService.hash(refresh(initial)))
                .isNotEqualTo(refresh(initial));
    }

    @Test
    void rotatingRefreshAndReplayRevokeTheSessionIncludingIssuedAccess() throws Exception {
        JsonNode rotated = refresh(initial, 200).body();
        assertThat(refresh(rotated)).isNotEqualTo(refresh(initial));
        call("GET", "/users", null, access(rotated), 200);
        refresh(initial, 401);
        call("GET", "/users", null, access(rotated), 401);
        refresh(rotated, 401);
        assertThat(
                        jdbc.queryForObject(
                                "select count(*) from auth_sessions where user_id = ? and"
                                        + " revoked_at is not null",
                                Integer.class,
                                userId))
                .isEqualTo(1);
    }

    @Test
    void concurrentRefreshHasOneWinnerAndReplayRevokesItsSession() throws Exception {
        CountDownLatch start = new CountDownLatch(1);
        Callable<Result> task =
                () -> {
                    start.await();
                    return refresh(initial, null);
                };
        try (var pool = Executors.newVirtualThreadPerTaskExecutor()) {
            var first = pool.submit(task);
            var second = pool.submit(task);
            start.countDown();
            Result a = first.get(), b = second.get();
            assertThat(List.of(a.status(), b.status())).containsExactlyInAnyOrder(200, 401);
            JsonNode winner = a.status() == 200 ? a.body() : b.body();
            call("GET", "/users", null, access(winner), 401);
        }
    }

    @Test
    void logoutRevokesOnlyTheCurrentSession() throws Exception {
        JsonNode other = login();
        call("POST", "/auth/logout", null, access(initial), 204);
        call("GET", "/users", null, access(initial), 401);
        refresh(initial, 401);
        call("GET", "/users", null, access(other), 200);
    }

    @Test
    void logoutAllInvalidatesEveryAccessAndRefreshToken() throws Exception {
        JsonNode other = login();
        call("POST", "/auth/logout-all", null, access(initial), 204);
        for (JsonNode auth : List.of(initial, other)) {
            call("GET", "/users", null, access(auth), 401);
            refresh(auth, 401);
        }
        call("GET", "/users", null, access(login()), 200);
    }

    @Test
    void passwordChangeRevokesAllDevicesAndNewCredentialsCanLogIn() throws Exception {
        JsonNode other = login();
        call(
                "PUT",
                "/users/" + userId + "/password",
                Map.of("currentPassword", PASSWORD, "newPassword", "ChangedPassword123"),
                access(initial),
                204);
        for (JsonNode auth : List.of(initial, other)) {
            call("GET", "/users", null, access(auth), 401);
            refresh(auth, 401);
        }
        call("POST", "/auth/login", Map.of("email", email, "password", PASSWORD), null, 401);
        JsonNode auth =
                call(
                                "POST",
                                "/auth/login",
                                Map.of("email", email, "password", "ChangedPassword123"),
                                null,
                                200)
                        .body();
        call("GET", "/users", null, access(auth), 200);
    }

    @Test
    void emailChangeInvalidatesAccessAndRefresh() throws Exception {
        String nextEmail = "changed-" + UUID.randomUUID() + "@example.com";
        call(
                "PUT",
                "/users/" + userId,
                Map.of("fullName", "Session Test", "email", nextEmail, "preferredLanguage", "en"),
                access(initial),
                409);
        call(
                "POST",
                "/auth/change-email",
                Map.of("newEmail", nextEmail, "currentPassword", PASSWORD),
                access(initial),
                202);
        String token =
                jdbc.query(
                                "select id, body_ciphertext from outbound_emails where user_id = ?"
                                        + " and purpose = 'change_email'",
                                (row, number) ->
                                        cipher.decrypt(
                                                row.getString("body_ciphertext"),
                                                row.getObject("id", UUID.class)),
                                userId)
                        .getFirst()
                        .split("#token=")[1]
                        .split("&")[0];
        call("POST", "/auth/confirm-email-change", Map.of("token", token), null, 204);
        call("GET", "/users", null, access(initial), 401);
        refresh(initial, 401);
        call("POST", "/auth/login", Map.of("email", nextEmail, "password", PASSWORD), null, 200);
    }

    @Test
    void inactiveAndExpiredSessionsCannotRefreshOrAuthenticate() throws Exception {
        jdbc.update("update users set is_active = false where id = ?", userId);
        refresh(initial, 401);
        jdbc.update("update users set is_active = true where id = ?", userId);
        JsonNode other = login();
        UUID sessionId = UUID.fromString(decoder.decode(access(other)).getClaimAsString("sid"));
        jdbc.update(
                "update auth_sessions set created_at = now() - interval '2 days', expires_at ="
                        + " now() - interval '1 day' where id = ?",
                sessionId);
        call("GET", "/users", null, access(other), 401);
        refresh(other, 401);
    }

    @Test
    void userCanListAndRevokeOwnSessionsButCannotRevokeOthers() throws Exception {
        JsonNode other = login();
        Result list = call("GET", "/auth/sessions", null, access(initial), 200);
        assertThat(list.body().size()).isEqualTo(2);
        UUID sessionId = UUID.fromString(decoder.decode(access(other)).getClaimAsString("sid"));
        call("DELETE", "/auth/sessions/" + sessionId, null, access(initial), 204);
        call("GET", "/users", null, access(other), 401);
        assertThat(call("GET", "/auth/sessions", null, access(initial), 200).body().size())
                .isEqualTo(1);
    }

    @Test
    void malformedRefreshAndUnauthenticatedSessionManagementAreRejected() throws Exception {
        call("POST", "/auth/refresh", Map.of("refreshToken", "invalid"), null, 401);
        call("POST", "/auth/refresh", Map.of(), null, 400);
        for (String path : List.of("/auth/logout", "/auth/logout-all"))
            call("POST", path, null, null, 401);
        call("GET", "/auth/sessions", null, null, 401);
    }

    private JsonNode login() throws Exception {
        return call("POST", "/auth/login", Map.of("email", email, "password", PASSWORD), null, 200)
                .body();
    }

    private Result refresh(JsonNode auth, Integer expected) throws Exception {
        return call("POST", "/auth/refresh", Map.of("refreshToken", refresh(auth)), null, expected);
    }

    @Test
    void userCreationMetadataRepresentsTheSameInstantAsTheIssuedSession() throws Exception {
        var stored =
                jdbc.queryForObject(
                        "select created_at from users where id=?",
                        java.time.OffsetDateTime.class,
                        userId);
        assertThat(
                        java.time.Duration.between(
                                        stored.toInstant(),
                                        decoder.decode(access(initial)).getIssuedAt())
                                .abs())
                .isLessThan(java.time.Duration.ofMinutes(1));
        var response = call("GET", "/users/" + userId, null, access(initial), 200).body();
        assertThatCode(() -> java.time.OffsetDateTime.parse(response.get("createdAt").asText()))
                .doesNotThrowAnyException();
    }

    private String access(JsonNode auth) {
        return auth.get("accessToken").asText();
    }

    private String refresh(JsonNode auth) {
        return auth.get("refreshToken").asText();
    }

    private Result call(String method, String path, Object body, String token, Integer expected)
            throws Exception {
        var request =
                HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + path))
                        .timeout(Duration.ofSeconds(20))
                        .header("Content-Type", "application/json");
        if (token != null) request.header("Authorization", "Bearer " + token);
        request.method(
                method,
                body == null
                        ? HttpRequest.BodyPublishers.noBody()
                        : HttpRequest.BodyPublishers.ofString(json.writeValueAsString(body)));
        var response = client.send(request.build(), HttpResponse.BodyHandlers.ofString());
        if (expected != null)
            assertThat(response.statusCode()).as(method + " " + path).isEqualTo(expected);
        return new Result(
                response.statusCode(),
                response.body().isBlank() ? json.nullNode() : json.readTree(response.body()));
    }
}
