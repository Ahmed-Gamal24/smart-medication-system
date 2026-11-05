package dev.smart.medication.app.administration;

import static org.assertj.core.api.Assertions.assertThat;

import dev.smart.medication.app.support.IsolatedPostgresDatabase;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@IsolatedPostgresDatabase
class PlatformAdministrationIntegrationTest {
    @LocalServerPort int port;
    @Autowired JdbcTemplate jdbc;
    @Autowired JsonMapper json;
    @Autowired PasswordEncoder passwords;
    final HttpClient client = HttpClient.newHttpClient();
    final List<UUID> accounts = new ArrayList<>(), devices = new ArrayList<>();
    static final String PASSWORD = "AdminDashboardTest123!";
    JsonNode admin, patient, pending;
    UUID administratorId;

    @BeforeEach
    void setup() throws Exception {
        administratorId = UUID.randomUUID(); accounts.add(administratorId);
        jdbc.update("insert into users(id,full_name,email,password_hash,role,preferred_language,email_verified)"
                + " values(?,'Dashboard Owner',?,?,'admin','ar',true)", administratorId,
                administratorId + "@example.com", passwords.encode(PASSWORD));
        admin = call("POST", "/auth/admin-login", loginBody(administratorId + "@example.com"), null, 200);
        patient = register("patient"); pending = register("doctor");
    }

    @AfterEach
    void cleanup() {
        for (UUID id : devices) jdbc.update("delete from hardware_assets where id=?", id);
        for (UUID id : accounts) {
            jdbc.update("delete from audit_events where actor_user_id=? or target_user_id=?", id, id);
            jdbc.update("delete from users where id=?", id);
        }
    }

    @Test
    void shellIsPublicButAllDataAndActionsRequireAnAdministrator() throws Exception {
        var response = client.send(HttpRequest.newBuilder(uri("/admin/index.html")).GET().build(), HttpResponse.BodyHandlers.ofString());
        assertThat(response.statusCode()).isEqualTo(200);
        assertThat(response.body()).contains("دخول صاحب المنصة").doesNotContain(PASSWORD);
        assertThat(response.headers().firstValue("Content-Security-Policy").orElseThrow())
                .contains("script-src 'self'", "frame-ancestors 'none'").doesNotContain("unsafe-inline");
        assertThat(response.headers().firstValue("Cache-Control").orElseThrow()).contains("no-store");
        for (String path : List.of("overview", "accounts", "applications", "activity", "operations", "devices")) {
            call("GET", "/api/admin/platform/" + path, null, null, 401);
            call("GET", "/api/admin/platform/" + path, null, patient, 403);
            call("GET", "/api/admin/platform/" + path, null, pending, 403);
        }
        call("POST", "/api/admin/platform/accounts/" + id(patient) + "/status", change(patient, false, "Not allowed"), patient, 403);
    }

    @Test
    void administratorLoginRejectsOtherRolesWithoutCreatingSessions() throws Exception {
        long before = jdbc.queryForObject("select count(*) from auth_sessions where user_id=?", Long.class, id(patient));
        call("POST", "/auth/admin-login", loginBody(email(patient)), null, 401);
        assertThat(jdbc.queryForObject("select count(*) from auth_sessions where user_id=?", Long.class, id(patient))).isEqualTo(before);
        call("POST", "/auth/admin-login", Map.of("email", email(admin), "password", "IncorrectPassword123!"), null, 401);
        assertThat(jdbc.queryForObject("select count(*) from audit_events where actor_user_id=? and event_type='ADMINISTRATOR_SIGNED_IN'", Integer.class, administratorId)).isEqualTo(1);
    }

    @Test
    void overviewAndAccountSearchArePaginatedAndContainNoSecretsOrClinicalData() throws Exception {
        JsonNode overview = call("GET", "/api/admin/platform/overview", null, admin, 200);
        assertThat(overview.get("registrations").size()).isEqualTo(7);
        assertThat(overview.get("administrator").get("id").asText()).isEqualTo(administratorId.toString());
        JsonNode page = call("GET", "/api/admin/platform/accounts?q=" + id(patient) + "&role=patient&state=active&limit=1", null, admin, 200);
        assertThat(page.get("total").asInt()).isEqualTo(1);
        assertThat(page.get("items").get(0).get("id").asText()).isEqualTo(id(patient).toString());
        assertThat(page.toString()).doesNotContain("password", "refreshToken", "passwordHash", "diagnosis", "medications");
        assertThat(call("GET", "/api/admin/platform/accounts?q=" + encode("%' OR 1=1 --"), null, admin, 200).get("total").asInt()).isZero();
        call("GET", "/api/admin/platform/accounts?role=owner", null, admin, 400);
        call("GET", "/api/admin/platform/accounts?limit=101", null, admin, 400);
        call("GET", "/api/admin/platform/accounts?offset=-1", null, admin, 400);
    }

    @Test
    void suspensionInvalidatesAccessAndRefreshAndReactivationNeverResurrectsOldSessions() throws Exception {
        JsonNode second = call("POST", "/auth/login", loginBody(email(patient)), null, 200);
        String path = "/api/admin/platform/accounts/" + id(patient) + "/status";
        call("POST", path, change(patient, false, "Investigating abuse"), admin, 200);
        for (JsonNode session : List.of(patient, second)) {
            call("GET", "/users", null, session, 401);
            call("POST", "/auth/refresh", Map.of("refreshToken", session.get("refreshToken").asText()), null, 401);
        }
        call("POST", "/auth/login", loginBody(email(patient)), null, 401);
        call("POST", path, Map.of("active", true, "securityVersion", 1, "reason", "Investigation complete"), admin, 200);
        call("GET", "/users", null, patient, 401);
        JsonNode fresh = call("POST", "/auth/login", loginBody(email(patient)), null, 200);
        call("GET", "/users", null, fresh, 200);
        assertThat(jdbc.queryForObject("select count(*) from audit_events where target_user_id=? and event_type in ('ACCOUNT_SUSPENDED','ACCOUNT_REACTIVATED')", Integer.class, id(patient))).isEqualTo(2);
    }

    @Test
    void actionsRequireReasonsRejectStaleVersionsAndProtectEveryAdministrator() throws Exception {
        String path = "/api/admin/platform/accounts/" + id(patient) + "/status";
        call("POST", path, change(patient, false, "  "), admin, 400);
        call("POST", path, Map.of("active", false, "securityVersion", 99, "reason", "Stale request"), admin, 409);
        call("POST", path, Map.of("active", false, "reason", "Missing version"), admin, 400);
        call("POST", "/api/admin/platform/accounts/" + administratorId + "/status", Map.of("active", false, "securityVersion", 0, "reason", "Self lockout"), admin, 403);
        call("POST", "/api/admin/platform/accounts/" + administratorId + "/revoke-sessions", Map.of("securityVersion", 0, "reason", "Self lockout"), admin, 403);
        call("POST", path, change(patient, false, "First change"), admin, 200);
        call("POST", path, change(patient, false, "Duplicate change"), admin, 409);
        call("GET", "/api/admin/platform/overview", null, admin, 200);
    }

    @Test
    void endingSessionsPreservesTheAccountAndProducesAnAuditableReason() throws Exception {
        call("POST", "/api/admin/platform/accounts/" + id(patient) + "/revoke-sessions", Map.of("securityVersion", 0, "reason", "Lost device"), admin, 200);
        call("GET", "/users", null, patient, 401);
        call("POST", "/auth/refresh", Map.of("refreshToken", patient.get("refreshToken").asText()), null, 401);
        call("POST", "/auth/login", loginBody(email(patient)), null, 200);
        JsonNode activity = call("GET", "/api/admin/platform/activity?q=" + id(patient), null, admin, 200);
        JsonNode row = activity.get("items").get(0);
        assertThat(row.get("eventType").asText()).isEqualTo("ACCOUNT_SESSIONS_REVOKED");
        assertThat(row.get("actorId").asText()).isEqualTo(administratorId.toString());
        assertThat(row.get("details").get("reason").asText()).isEqualTo("Lost device");
    }

    @Test
    void applicationsCanBeFoundReviewedAndReadInTheirNewStatus() throws Exception {
        JsonNode application = call("POST", "/api/doctor-applications", Map.of("licenseNumber", "LIC-" + id(pending), "specialty", "Cardiology", "hospitalName", "Test Clinic"), pending, 201);
        // Search by the exact professional license, not by a guessed patient's details.
        String query = "/api/admin/platform/applications?q=" + encode(application.get("licenseNumber").asText()) + "&status=";
        assertThat(call("GET", query + "pending", null, admin, 200).get("total").asInt()).isEqualTo(1);
        call("POST", "/api/admin/doctor-applications/" + application.get("id").asText() + "/review", Map.of("decision", "approved", "reason", "License independently verified", "revision", application.get("revision").asInt()), admin, 200);
        assertThat(call("GET", query + "pending", null, admin, 200).get("total").asInt()).isZero();
        assertThat(call("GET", query + "approved", null, admin, 200).get("items").get(0).get("reviewReason").asText()).isEqualTo("License independently verified");
        call("GET", "/api/doctor-applications/me", null, pending, 401);
        JsonNode doctor = call("POST", "/auth/login", loginBody(email(pending)), null, 200);
        assertThat(doctor.get("role").asText()).isEqualTo("doctor");
        call("GET", "/api/admin/platform/overview", null, doctor, 403);
        call("GET", "/api/admin/platform/applications?status=unknown", null, admin, 400);
    }

    @Test
    void deviceInventoryAndOperationCountsNeverExposeCredentialOrMessageBodies() throws Exception {
        JsonNode credential = call("POST", "/api/admin/hardware-assets", Map.of("serial", "TEST-" + UUID.randomUUID(), "slotCount", 7), admin, 200);
        devices.add(UUID.fromString(credential.get("assetId").asText()));
        JsonNode inventory = call("GET", "/api/admin/platform/devices?q=" + credential.get("serial").asText(), null, admin, 200);
        assertThat(inventory.get("total").asInt()).isEqualTo(1);
        assertThat(inventory.toString()).doesNotContain(credential.get("deviceToken").asText(), "token_hash", "tokenHash", "wifi", "patient");
        JsonNode operations = call("GET", "/api/admin/platform/operations", null, admin, 200);
        assertThat(operations.get("database").asText()).isEqualTo("up");
        assertThat(operations.toString()).doesNotContain("ciphertext", "recipient", "password", "refreshToken");
        var response = client.send(HttpRequest.newBuilder(uri("/api/admin/platform/overview")).header("Authorization", "Bearer " + admin.get("accessToken").asText()).GET().build(), HttpResponse.BodyHandlers.ofString());
        assertThat(response.headers().firstValue("Cache-Control").orElseThrow()).contains("no-store");
    }

    private JsonNode register(String role) throws Exception {
        JsonNode account = call("POST", "/auth/register", Map.of("fullName", "Dashboard Test " + role, "email", UUID.randomUUID() + "@example.com", "password", PASSWORD, "role", role, "preferredLanguage", "ar"), null, 201);
        accounts.add(id(account)); jdbc.update("update users set email_verified=true where id=?", id(account)); return account;
    }
    private UUID id(JsonNode account) { return UUID.fromString(account.get("userId").asText()); }
    private String email(JsonNode account) { return jdbc.queryForObject("select email from users where id=?", String.class, id(account)); }
    private Map<String, Object> loginBody(String email) { return Map.of("email", email, "password", PASSWORD); }
    private Map<String, Object> change(JsonNode account, boolean active, String reason) { return Map.of("active", active, "securityVersion", 0, "reason", reason); }
    private String encode(String value) { return URLEncoder.encode(value, StandardCharsets.UTF_8); }
    private URI uri(String path) { return URI.create("http://127.0.0.1:" + port + path); }
    private JsonNode call(String method, String path, Object body, JsonNode auth, int expected) throws Exception {
        var request = HttpRequest.newBuilder(uri(path)).header("Content-Type", "application/json");
        if (auth != null) request.header("Authorization", "Bearer " + auth.get("accessToken").asText());
        request.method(method, body == null ? HttpRequest.BodyPublishers.noBody() : HttpRequest.BodyPublishers.ofString(json.writeValueAsString(body)));
        var response = client.send(request.build(), HttpResponse.BodyHandlers.ofString());
        assertThat(response.statusCode()).as(method + " " + path + ": " + (response.statusCode() >= 400 ? response.body() : "")).isEqualTo(expected);
        return response.body().isBlank() ? json.nullNode() : json.readTree(response.body());
    }
}
