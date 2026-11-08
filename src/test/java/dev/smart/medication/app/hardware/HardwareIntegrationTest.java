package dev.smart.medication.app.hardware;

import static org.assertj.core.api.Assertions.*;

import dev.smart.medication.app.auth.session.SessionService;
import dev.smart.medication.app.support.IsolatedPostgresDatabase;

import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.jdbc.core.JdbcTemplate;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.net.URI;
import java.net.http.*;
import java.time.OffsetDateTime;
import java.util.*;
import java.util.concurrent.*;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@IsolatedPostgresDatabase
class HardwareIntegrationTest {
    @LocalServerPort int port;
    @Autowired JdbcTemplate jdbc;
    @Autowired JsonMapper json;
    List<UUID> users = new ArrayList<>(), assets = new ArrayList<>();
    JsonNode patient, other, admin, credential;
    HttpClient client = HttpClient.newHttpClient();
    static final String PASSWORD = "HardwareTestPassword123";

    @BeforeEach
    void setup() throws Exception {
        patient = register();
        other = register();
        JsonNode operator = register();
        UUID id = id(operator);
        jdbc.update("update users set role='admin' where id=?", id);
        String email = jdbc.queryForObject("select email from users where id=?", String.class, id);
        admin =
                call(
                        "POST",
                        "/auth/login",
                        Map.of("email", email, "password", PASSWORD),
                        null,
                        200);
        credential =
                call(
                        "POST",
                        "/api/admin/hardware-assets",
                        Map.of("serial", "BOX-" + UUID.randomUUID(), "slotCount", 4),
                        token(admin),
                        200);
        assets.add(asset());
    }

    @AfterEach
    void cleanup() {
        for (UUID asset : assets) jdbc.update("delete from hardware_assets where id=?", asset);
        for (UUID user : users) {
            jdbc.update("delete from dose_occurrences where patient_id=?", user);
            jdbc.update("delete from dose_records where patient_id=?", user);
            jdbc.update("delete from prescriptions where patient_id=?", user);
            jdbc.update("delete from smart_boxes where patient_id=?", user);
            jdbc.update("delete from users where id=?", user);
        }
        client.close();
    }

    @Test
    void hardwareCredentialsAreHashedAndUserTokensCannotImpersonateADevice() throws Exception {
        assertThat(
                        jdbc.queryForObject(
                                "select token_hash from hardware_assets where id=?",
                                String.class,
                                asset()))
                .isEqualTo(SessionService.hash(device()));
        call("GET", "/api/hardware/config", null, token(patient), 401);
        call("GET", "/users", null, device(), 401);
        call(
                "POST",
                "/api/admin/hardware-assets",
                Map.of("serial", "unapproved", "slotCount", 4),
                token(patient),
                403);
        JsonNode config = call("GET", "/api/hardware/config", null, device(), 200);
        assertThat(config.get("paired").asBoolean()).isFalse();
        assertThat(config.has("patientId")).isFalse();
    }

    @Test
    void physicalTicketsAreSingleUseAndDoNotAllowStealingAnActivePairing() throws Exception {
        String ticket = ticket();
        JsonNode paired = claim(ticket, patient, 200);
        assertThat(paired.get("pairingRevision").asLong()).isEqualTo(1);
        claim(ticket, other, 400);
        call("POST", "/api/hardware/pairing-ticket", null, device(), 409);
        call("GET", "/api/smart-boxes/" + paired.get("boxId").asText(), null, token(other), 403);
        JsonNode config = call("GET", "/api/hardware/config", null, device(), 200);
        assertThat(config.get("paired").asBoolean()).isTrue();
        assertThat(config.has("patientId")).isFalse();
    }

    @Test
    void expiredTicketsCannotBeClaimedAndTwoClaimantsHaveOneWinner() throws Exception {
        String expired = ticket();
        jdbc.update(
                "update hardware_assets set pairing_expires_at=now()-interval '1 second' where"
                        + " id=?",
                asset());
        claim(expired, patient, 400);
        String ticket = ticket();
        CountDownLatch start = new CountDownLatch(1);
        try (var pool = Executors.newVirtualThreadPerTaskExecutor()) {
            var one =
                    pool.submit(
                            () -> {
                                start.await();
                                return raw(
                                                "POST",
                                                "/api/device-pairing/claim",
                                                Map.of("ticket", ticket),
                                                token(patient))
                                        .statusCode();
                            });
            var two =
                    pool.submit(
                            () -> {
                                start.await();
                                return raw(
                                                "POST",
                                                "/api/device-pairing/claim",
                                                Map.of("ticket", ticket),
                                                token(other))
                                        .statusCode();
                            });
            start.countDown();
            assertThat(List.of(one.get(), two.get())).containsExactlyInAnyOrder(200, 400);
        }
    }

    @Test
    void hardwareEventsAreRetrySafeAndAnOpenedLidIsNotProofOfIngestion() throws Exception {
        JsonNode paired = claim(ticket(), patient, 200);
        UUID compartment = compartment(UUID.fromString(paired.get("boxId").asText()));
        Map<String, Object> event = event(compartment, paired.get("pairingRevision").asLong());
        JsonNode first = call("POST", "/api/hardware/events", event, device(), 200);
        assertThat(call("POST", "/api/hardware/events", event, device(), 200)).isEqualTo(first);
        assertThat(
                        jdbc.queryForObject(
                                "select count(*) from hardware_events where asset_id=?",
                                Integer.class,
                                asset()))
                .isEqualTo(1);
        assertThat(
                        jdbc.queryForObject(
                                "select count(*) from dose_records where patient_id=?",
                                Integer.class,
                                id(patient)))
                .isZero();
        Map<String, Object> changed = new HashMap<>(event);
        changed.put("type", "closed");
        call("POST", "/api/hardware/events", changed, device(), 409);
        call("DELETE", "/api/box-logs/" + first.get("logId").asText(), null, token(patient), 403);
        call(
                "PUT",
                "/api/box-logs/" + first.get("logId").asText(),
                Map.of("compartmentId", compartment, "eventType", "closed", "triggeredBy", "app"),
                token(patient),
                403);
    }

    @Test
    void deviceCannotReportAnotherBoxesCompartmentOrForgePatientTelemetry() throws Exception {
        JsonNode paired = claim(ticket(), patient, 200);
        UUID box = UUID.randomUUID();
        jdbc.update(
                "insert into"
                    + " smart_boxes(id,patient_id,device_serial,device_serial_number,is_paired,created_at)"
                    + " values(?,?,?,?,false,now())",
                box,
                id(other),
                box.toString(),
                box.toString());
        call("POST", "/api/hardware/events", event(compartment(box), 1), device(), 403);
        call(
                "POST",
                "/api/hardware/heartbeat",
                Map.of("firmwareVersion", "2.0", "wifiSsid", "Test network"),
                device(),
                200);
        call(
                "PUT",
                "/api/smart-boxes/" + paired.get("boxId").asText(),
                Map.of(
                        "patientId",
                        id(patient),
                        "deviceSerialNumber",
                        credential.get("serial").asText(),
                        "firmwareVersion",
                        "forged",
                        "online",
                        true,
                        "lastSeenAt",
                        "2050-01-01T00:00:00Z"),
                token(patient),
                200);
        assertThat(
                        jdbc.queryForObject(
                                "select firmware_version from smart_boxes where id=?",
                                String.class,
                                UUID.fromString(paired.get("boxId").asText())))
                .isEqualTo("2.0");
    }

    @Test
    void unpairingPreservesPrivateHistoryAndRejectsThePreviousOwnersOfflineQueue()
            throws Exception {
        JsonNode first = claim(ticket(), patient, 200);
        UUID box = UUID.fromString(first.get("boxId").asText());
        UUID compartment = compartment(box);
        Map<String, Object> event = event(compartment, first.get("pairingRevision").asLong());
        call("POST", "/api/hardware/events", event, device(), 200);
        call("DELETE", "/api/device-pairing/" + box, null, token(other), 403);
        call("DELETE", "/api/device-pairing/" + box, null, token(patient), 204);
        assertThat(
                        jdbc.queryForObject(
                                "select count(*) from box_logs where compartment_id=?",
                                Integer.class,
                                compartment))
                .isEqualTo(1);
        JsonNode second = claim(ticket(), other, 200);
        assertThat(second.get("pairingRevision").asLong())
                .isGreaterThan(first.get("pairingRevision").asLong());
        assertThat(second.get("boxId").asText()).isNotEqualTo(first.get("boxId").asText());
        call("POST", "/api/hardware/events", event, device(), 409);
        call("GET", "/api/smart-boxes/" + box, null, token(other), 403);
    }

    @Test
    void credentialRotationAndRevocationTakeEffectImmediately() throws Exception {
        claim(ticket(), patient, 200);
        String old = device();
        JsonNode rotated =
                call(
                        "POST",
                        "/api/admin/hardware-assets/" + asset() + "/rotate",
                        Map.of("reason", "Test rotation"),
                        token(admin),
                        200);
        call("GET", "/api/hardware/config", null, old, 401);
        call("GET", "/api/hardware/config", null, rotated.get("deviceToken").asText(), 200);
        call(
                "POST",
                "/api/admin/hardware-assets/" + asset() + "/revoke",
                Map.of("reason", "Test revocation"),
                token(admin),
                204);
        call("GET", "/api/hardware/config", null, rotated.get("deviceToken").asText(), 401);
    }

    @Test
    void explicitHardwareDoseConfirmationChecksTheAssignmentAndRecordsTheHardwareSourceOnce()
            throws Exception {
        JsonNode paired = claim(ticket(), patient, 200);
        UUID box = UUID.fromString(paired.get("boxId").asText()), compartment = compartment(box);
        UUID doctor = UUID.randomUUID();
        users.add(doctor);
        jdbc.update(
                "insert into users(id,full_name,email,password_hash,role,email_verified)"
                        + " values(?,'Hardware test doctor',?,'test','doctor',true)",
                doctor,
                doctor + "@example.com");
        jdbc.update("insert into patient_profiles(user_id,timezone) values(?,'UTC')", id(patient));
        UUID prescription = UUID.randomUUID(),
                medication = UUID.randomUUID(),
                schedule = UUID.randomUUID(),
                occurrence = UUID.randomUUID();
        OffsetDateTime due = OffsetDateTime.now(java.time.ZoneOffset.UTC).minusMinutes(10);
        jdbc.update(
                "insert into prescriptions(id,doctor_id,patient_id,start_date,reminders_enabled) values(?,?,?,?,true)",
                prescription,
                doctor,
                id(patient),
                due.toLocalDate().minusDays(1));
        jdbc.update(
                "insert into medications(id,prescription_id,drug_name,dosage,created_at,updated_at)"
                        + " values(?,?,'Hardware test medicine','5 mg',now(),now())",
                medication,
                prescription);
        jdbc.update(
                "insert into"
                    + " medication_schedules(id,medication_id,scheduled_time,frequency,created_at,updated_at,planning_starts_at)"
                    + " values(?,?,?,'daily',now(),now(),now()-interval '2 days')",
                schedule,
                medication,
                java.sql.Time.valueOf(due.toLocalTime()));
        jdbc.update(
                "insert into"
                    + " dose_occurrences(id,patient_id,prescription_id,medication_id,schedule_id,local_date,scheduled_at,timezone,drug_name,dosage)"
                    + " values(?,?,?,?,?,?,?,'UTC','Hardware test medicine','5 mg')",
                occurrence,
                id(patient),
                prescription,
                medication,
                schedule,
                due.toLocalDate(),
                due);
        Map<String, Object> confirmation =
                Map.of(
                        "eventId",
                        UUID.randomUUID(),
                        "pairingRevision",
                        paired.get("pairingRevision").asLong(),
                        "compartmentId",
                        compartment,
                        "occurrenceId",
                        occurrence,
                        "occurredAt",
                        OffsetDateTime.now().toString());
        call("POST", "/api/hardware/confirm-dose", confirmation, token(patient), 401);
        call("POST", "/api/hardware/confirm-dose", confirmation, device(), 403);
        jdbc.update(
                "update box_compartments set medication_id=? where id=?", medication, compartment);
        JsonNode first = call("POST", "/api/hardware/confirm-dose", confirmation, device(), 200);
        assertThat(first.get("status").asText()).isEqualTo("taken");
        assertThat(call("POST", "/api/hardware/confirm-dose", confirmation, device(), 200))
                .isEqualTo(first);
        assertThat(
                        jdbc.queryForObject(
                                "select count(*) from dose_records where patient_id=?",
                                Integer.class,
                                id(patient)))
                .isEqualTo(1);
        assertThat(
                        jdbc.queryForObject(
                                "select confirmed_by from dose_records where patient_id=?",
                                String.class,
                                id(patient)))
                .isEqualTo("hardware");
    }

    @Test
    void slotsMatchTheProvisionedManifestAndCannotBeAssignedTwice() throws Exception {
        JsonNode paired = claim(ticket(), patient, 200);
        UUID box = UUID.fromString(paired.get("boxId").asText());
        assertThat(paired.get("slotCount").asInt()).isEqualTo(4);
        call(
                "POST",
                "/api/box-compartments",
                Map.of("boxId", box, "compartmentNumber", 5),
                token(patient),
                400);
        call(
                "POST",
                "/api/box-compartments",
                Map.of("boxId", box, "compartmentNumber", 1),
                token(patient),
                200);
        call(
                "POST",
                "/api/box-compartments",
                Map.of("boxId", box, "compartmentNumber", 1),
                token(patient),
                409);
    }

    @Test
    void medicationAssignmentRejectsEndedCoursesAndBoxFiltersCannotCrossOwners() throws Exception {
        JsonNode paired = claim(ticket(), patient, 200);
        UUID box = UUID.fromString(paired.get("boxId").asText());
        UUID doctor = UUID.randomUUID();
        users.add(doctor);
        jdbc.update(
                "insert into users(id,full_name,email,password_hash,role,email_verified)"
                    + " values(?,'Slot test doctor',?,'unused','doctor',true)",
                doctor,
                doctor + "@example.com");
        UUID prescription = UUID.randomUUID(), medication = UUID.randomUUID();
        jdbc.update(
                "insert into prescriptions(id,doctor_id,patient_id,start_date,end_date)"
                    + " values(?,?,?,current_date-10,current_date-1)",
                prescription,
                doctor,
                id(patient));
        jdbc.update(
                "insert into medications(id,prescription_id,drug_name,dosage,created_at,updated_at)"
                    + " values(?,?,'Slot test medication','As prescribed',now(),now())",
                medication,
                prescription);
        Map<String, Object> assignment =
                Map.of("boxId", box, "compartmentNumber", 1, "medicationId", medication);
        call("POST", "/api/box-compartments", assignment, token(patient), 409);
        jdbc.update("update prescriptions set end_date=null where id=?", prescription);
        call("POST", "/api/box-compartments", assignment, token(patient), 200);
        assertThat(call("GET", "/api/box-compartments?boxId=" + box, null, token(patient), 200))
                .hasSize(1);
        call("GET", "/api/box-compartments?boxId=" + box, null, token(other), 403);
        call(
                "POST",
                "/api/admin/hardware-assets/" + asset() + "/manifest",
                Map.of("slotCount", 1, "reason", "Verified physical manifest"),
                token(admin),
                204);
        call(
                "POST",
                "/api/box-compartments",
                Map.of("boxId", box, "compartmentNumber", 2),
                token(patient),
                400);
    }

    private Map<String, Object> event(UUID compartment, long revision) {
        return Map.of(
                "eventId",
                UUID.randomUUID(),
                "pairingRevision",
                revision,
                "compartmentId",
                compartment,
                "type",
                "opened",
                "occurredAt",
                OffsetDateTime.now().minusMinutes(1).toString());
    }

    private UUID compartment(UUID box) {
        UUID id = UUID.randomUUID();
        jdbc.update(
                "insert into box_compartments(id,box_id,compartment_number) values(?,?,1)",
                id,
                box);
        return id;
    }

    private String ticket() throws Exception {
        return call("POST", "/api/hardware/pairing-ticket", null, device(), 200)
                .get("ticket")
                .asText();
    }

    private JsonNode claim(String ticket, JsonNode owner, int expected) throws Exception {
        return call(
                "POST",
                "/api/device-pairing/claim",
                Map.of("ticket", ticket, "deviceName", "Test box"),
                token(owner),
                expected);
    }

    private UUID asset() {
        return UUID.fromString(credential.get("assetId").asText());
    }

    private String device() {
        return credential.get("deviceToken").asText();
    }

    private String token(JsonNode auth) {
        return auth.get("accessToken").asText();
    }

    private UUID id(JsonNode auth) {
        return UUID.fromString(auth.get("userId").asText());
    }

    private JsonNode register() throws Exception {
        JsonNode value =
                call(
                        "POST",
                        "/auth/register",
                        Map.of(
                                "fullName",
                                "Hardware test",
                                "email",
                                UUID.randomUUID() + "@example.com",
                                "password",
                                PASSWORD,
                                "role",
                                "patient",
                                "preferredLanguage",
                                "en"),
                        null,
                        201);
        users.add(id(value));
        jdbc.update("update users set email_verified=true where id=?", id(value));
        return value;
    }

    private HttpResponse<String> raw(String method, String path, Object body, String token)
            throws Exception {
        var request =
                HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + path))
                        .header("Content-Type", "application/json");
        if (token != null) request.header("Authorization", "Bearer " + token);
        return client.send(
                request.method(
                                method,
                                body == null
                                        ? HttpRequest.BodyPublishers.noBody()
                                        : HttpRequest.BodyPublishers.ofString(
                                                json.writeValueAsString(body)))
                        .build(),
                HttpResponse.BodyHandlers.ofString());
    }

    private JsonNode call(String method, String path, Object body, String token, int expected)
            throws Exception {
        var response = raw(method, path, body, token);
        assertThat(response.statusCode()).as(path + ": " + response.body()).isEqualTo(expected);
        return response.body().isBlank() ? json.nullNode() : json.readTree(response.body());
    }
}
