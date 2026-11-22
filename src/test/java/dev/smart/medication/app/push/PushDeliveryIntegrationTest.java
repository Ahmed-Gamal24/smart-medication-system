package dev.smart.medication.app.push;

import static org.assertj.core.api.Assertions.*;

import com.sun.net.httpserver.HttpServer;

import dev.smart.medication.app.support.IsolatedPostgresDatabase;

import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.TestPropertySource;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.net.*;
import java.net.http.*;
import java.nio.charset.StandardCharsets;
import java.util.*;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@IsolatedPostgresDatabase
@TestPropertySource(properties = "app.push.enabled=true")
class PushDeliveryIntegrationTest {
    @LocalServerPort int port;
    @Autowired JdbcTemplate jdbc;
    @Autowired JsonMapper json;
    @Autowired PushOutbox outbox;
    List<UUID> users = new ArrayList<>();
    JsonNode user, other;
    String token;
    HttpClient client = HttpClient.newHttpClient();
    FakeProvider provider;
    PushDelivery delivery;

    class FakeProvider extends ExpoPushTransport {
        int sends, receipts;
        Result next = new Result(true, "test-ticket", null, false);

        FakeProvider() {
            super(json, "http://127.0.0.1/unused", "http://127.0.0.1/unused", "");
        }

        @Override
        public Result send(String token, String notification, String language, String type) {
            sends++;
            return next;
        }

        @Override
        public Result receipt(String ticket) {
            receipts++;
            return new Result(true, null, null, false);
        }
    }

    @BeforeEach
    void setup() throws Exception {
        user = register("patient");
        other = register("patient");
        token = "ExpoPushToken[" + UUID.randomUUID().toString().replace("-", "") + "]";
        provider = new FakeProvider();
        delivery = new PushDelivery(outbox, provider);
    }

    @AfterEach
    void cleanup() {
        provider.close();
        client.close();
        for (UUID id : users) {
            jdbc.update("delete from dose_occurrences where patient_id=?", id);
            jdbc.update("delete from dose_records where patient_id=?", id);
            jdbc.update("delete from prescriptions where patient_id=?", id);
            jdbc.update("delete from users where id=?", id);
        }
    }

    @Test
    void registrationIsEncryptedSessionBoundAndPrivateToItsOwner() throws Exception {
        JsonNode registration = bind(user);
        UUID id = UUID.fromString(registration.get("id").asText());
        assertThat(registration.has("token")).isFalse();
        assertThat(
                        jdbc.queryForObject(
                                "select token_ciphertext from push_registrations where id=?",
                                String.class,
                                id))
                .doesNotContain(token);
        assertThat(call("GET", "/api/push-devices", null, user, 200).size()).isEqualTo(1);
        assertThat(call("GET", "/api/push-devices", null, other, 200).size()).isZero();
        call("DELETE", "/api/push-devices/" + id, null, other, 204);
        assertThat(
                        jdbc.queryForObject(
                                "select count(*) from push_registrations where id=?",
                                Integer.class,
                                id))
                .isEqualTo(1);
    }

    @Test
    void localMedicationModeKeepsCareUpdatesAndStopsRemoteDoseReminders() throws Exception {
        bind(user);
        call("PUT", "/api/push-devices/preferences", Map.of("medicationEnabled", false), user, 204);
        UUID reminder = notification(id(user), "reminder");
        UUID care = notification(id(user), "system");
        delivery.flush();
        assertThat(provider.sends).isEqualTo(1);
        assertThat(state(care)).isEqualTo("awaiting_receipt");
        assertThat(
                        jdbc.queryForObject(
                                "select count(*) from push_jobs where notification_id=?",
                                Integer.class,
                                reminder))
                .isZero();
        assertThat(call("GET", "/api/push-devices", null, user, 200).size()).isEqualTo(1);
    }

    @Test
    void resolvedDoctorRequestIsRecheckedBeforeTransmission() throws Exception {
        bind(user);
        UUID doctor = id(other), relation = UUID.randomUUID(), notification = UUID.randomUUID();
        jdbc.update("update users set role='doctor' where id=?", doctor);
        jdbc.update(
                "insert into doctor_patient_relations(id,doctor_user_id,patient_user_id)"
                        + " values(?,?,?)",
                relation,
                doctor,
                id(user));
        jdbc.update(
                "insert into"
                    + " notifications(id,user_id,type,title,message,doctor_relation_id,relation_requested_at,created_at)"
                    + " select"
                    + " ?,patient_user_id,'doctor_request','Request','Request',id,requested_at,now()"
                    + " from doctor_patient_relations where id=?",
                notification,
                relation);
        outbox.enqueue();
        jdbc.update("update doctor_patient_relations set status='rejected' where id=?", relation);
        delivery.flush();
        assertThat(provider.sends).isZero();
        assertThat(state(notification)).isEqualTo("cancelled");
    }

    @Test
    void acceptedTicketsAreNotMarkedDeliveredUntilAReceiptAndAreNotSentTwice() throws Exception {
        bind(user);
        UUID notification = notification(id(user), "system");
        delivery.flush();
        delivery.flush();
        assertThat(provider.sends).isEqualTo(1);
        assertThat(state(notification)).isEqualTo("awaiting_receipt");
        jdbc.update(
                "update push_jobs set next_attempt_at=now() where notification_id=?", notification);
        delivery.flush();
        assertThat(provider.receipts).isEqualTo(1);
        assertThat(state(notification)).isEqualTo("sent");
        delivery.flush();
        assertThat(provider.sends).isEqualTo(1);
    }

    @Test
    void invalidDeviceTokensAreDisabledAndTransientFailuresBackOff() throws Exception {
        bind(user);
        UUID notification = notification(id(user), "system");
        provider.next = new ExpoPushTransport.Result(false, null, "ProviderHttp429", true);
        delivery.flush();
        assertThat(state(notification)).isEqualTo("pending");
        delivery.flush();
        assertThat(provider.sends).isEqualTo(1);
        provider.next = new ExpoPushTransport.Result(false, null, "DeviceNotRegistered", false);
        jdbc.update(
                "update push_jobs set next_attempt_at=now() where notification_id=?", notification);
        delivery.flush();
        assertThat(state(notification)).isEqualTo("failed");
        assertThat(
                        jdbc.queryForObject(
                                "select is_active from push_registrations where user_id=?",
                                Boolean.class,
                                id(user)))
                .isFalse();
    }

    @Test
    void signoutCancelsQueuedPushesBeforeProviderTransmission() throws Exception {
        bind(user);
        UUID notification = notification(id(user), "system");
        outbox.enqueue();
        call("POST", "/auth/logout", null, user, 204);
        delivery.flush();
        assertThat(provider.sends).isZero();
        assertThat(state(notification)).isEqualTo("cancelled");
    }

    @Test
    void sharedDeviceTransferCannotSendThePreviousAccountsQueuedNotifications() throws Exception {
        bind(user);
        UUID old = notification(id(user), "system");
        outbox.enqueue();
        bind(other);
        UUID next = notification(id(other), "system");
        delivery.flush();
        assertThat(provider.sends).isEqualTo(1);
        assertThat(
                        jdbc.queryForObject(
                                "select count(*) from push_jobs where notification_id=?",
                                Integer.class,
                                old))
                .isZero();
        assertThat(state(next)).isEqualTo("awaiting_receipt");
    }

    @org.junit.jupiter.params.ParameterizedTest
    @org.junit.jupiter.params.provider.ValueSource(booleans = {false, true})
    void caregiverConsentAndPrescriptionChoiceAreRecheckedAfterAnAlertWasQueued(
            boolean disablePrescription) throws Exception {
        JsonNode caregiver = register("caregiver");
        bind(caregiver);
        UUID doctor = UUID.randomUUID();
        users.add(doctor);
        jdbc.update(
                "insert into users(id,full_name,email,password_hash,role) values(?,'Push test"
                        + " doctor',?,'test','doctor')",
                doctor,
                doctor + "@example.com");
        UUID prescription = UUID.randomUUID(),
                medication = UUID.randomUUID(),
                schedule = UUID.randomUUID(),
                occurrence = UUID.randomUUID();
        jdbc.update(
                "insert into prescriptions(id,doctor_id,patient_id,start_date,reminders_enabled)"
                        + " values(?,?,?,current_date,true)",
                prescription,
                doctor,
                id(user));
        jdbc.update(
                "insert into medications(id,prescription_id,drug_name,dosage,created_at,updated_at)"
                        + " values(?,?,'Private medication','5 mg',now(),now())",
                medication,
                prescription);
        jdbc.update(
                "insert into"
                    + " medication_schedules(id,medication_id,scheduled_time,frequency,created_at,updated_at)"
                    + " values(?,?,'09:00','daily',now(),now())",
                schedule,
                medication);
        jdbc.update(
                "insert into"
                    + " dose_occurrences(id,patient_id,prescription_id,medication_id,schedule_id,local_date,scheduled_at,timezone,drug_name,dosage,status)"
                    + " values(?,?,?,?,?,current_date,now()-interval '2 hours','UTC','Private"
                    + " medication','5 mg','missed')",
                occurrence,
                id(user),
                prescription,
                medication,
                schedule);
        jdbc.update(
                "insert into"
                    + " caregiver_relations(caregiver_user_id,patient_user_id,status,can_receive_alerts)"
                    + " values(?,?,'accepted',true)",
                id(caregiver),
                id(user));
        UUID notification = notification(id(caregiver), "caregiver_alert");
        jdbc.update(
                "insert into dose_notification_events(occurrence_id,user_id,kind,notification_id)"
                        + " values(?,?,'caregiver_alert',?)",
                occurrence,
                id(caregiver),
                notification);
        outbox.enqueue();
        if (disablePrescription) {
            // Simulate a queued/in-flight alert observing a later prescription opt-out.
            jdbc.update(
                    "update prescriptions set reminders_enabled=false where id=?", prescription);
        } else
            jdbc.update(
                    "update caregiver_relations set status='revoked' where caregiver_user_id=?",
                    id(caregiver));
        delivery.flush();
        assertThat(provider.sends).isZero();
        assertThat(state(notification)).isEqualTo("cancelled");
    }

    @Test
    void theRealHttpAdapterSendsGenericContentAndUnderstandsReceiptErrors() throws Exception {
        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        List<String> received = new ArrayList<>();
        server.createContext(
                "/send",
                exchange -> {
                    String body =
                            new String(
                                    exchange.getRequestBody().readAllBytes(),
                                    StandardCharsets.UTF_8);
                    received.add(body);
                    byte[] response =
                            "{\"data\":{\"status\":\"ok\",\"id\":\"ticket\"}}"
                                    .getBytes(StandardCharsets.UTF_8);
                    exchange.sendResponseHeaders(200, response.length);
                    exchange.getResponseBody().write(response);
                    exchange.close();
                });
        server.createContext(
                "/receipts",
                exchange -> {
                    byte[] response =
                            "{\"data\":{\"ticket\":{\"status\":\"error\",\"details\":{\"error\":\"DeviceNotRegistered\"}}}}"
                                    .getBytes(StandardCharsets.UTF_8);
                    exchange.sendResponseHeaders(200, response.length);
                    exchange.getResponseBody().write(response);
                    exchange.close();
                });
        server.start();
        String base = "http://127.0.0.1:" + server.getAddress().getPort();
        var adapter =
                new ExpoPushTransport(
                        json, base + "/send", base + "/receipts", "test-provider-secret");
        try {
            assertThat(adapter.send(token, UUID.randomUUID().toString()).ok()).isTrue();
            assertThat(
                            adapter.send(
                                            token,
                                            UUID.randomUUID().toString(),
                                            "ar",
                                            "doctor_request")
                                    .ok())
                    .isTrue();
            assertThat(json.readTree(received.getLast()).get("title").asText())
                    .isEqualTo("طلب مشاركة من طبيب");
            assertThat(json.readTree(received.getLast()).get("data").has("notificationId"))
                    .isTrue();
            assertThat(json.readTree(received.getLast()).get("channelId").asText())
                    .isEqualTo("care-requests");
            assertThat(adapter.receipt("ticket").error()).isEqualTo("DeviceNotRegistered");
            assertThat(received.getFirst())
                    .doesNotContain("Private medication")
                    .doesNotContain("patientId")
                    .doesNotContain("5 mg");
        } finally {
            adapter.close();
            server.stop(0);
        }
    }

    @Test
    void queueEnqueueAdvancesPastAlreadyQueuedBatches() throws Exception {
        bind(user);
        for (int i = 0; i < 205; i++) notification(id(user), "system");
        outbox.enqueue();
        assertThat(
                        jdbc.queryForObject(
                                "select count(*) from push_jobs j join notifications n on"
                                        + " n.id=j.notification_id where n.user_id=?",
                                Integer.class,
                                id(user)))
                .isEqualTo(200);
        outbox.enqueue();
        assertThat(
                        jdbc.queryForObject(
                                "select count(*) from push_jobs j join notifications n on"
                                        + " n.id=j.notification_id where n.user_id=?",
                                Integer.class,
                                id(user)))
                .isEqualTo(205);
    }

    private UUID notification(UUID user, String kind) {
        UUID id = UUID.randomUUID();
        jdbc.update(
                "insert into notifications(id,user_id,type,title,message,created_at)"
                        + " values(?,?,?,'Private medication details','Private medication"
                        + " details',now())",
                id,
                user,
                kind);
        return id;
    }

    private String state(UUID notification) {
        return jdbc.queryForObject(
                "select state from push_jobs where notification_id=?", String.class, notification);
    }

    private JsonNode bind(JsonNode owner) throws Exception {
        return call(
                "POST",
                "/api/push-devices",
                Map.of("token", token, "platform", "android"),
                owner,
                200);
    }

    private UUID id(JsonNode owner) {
        return UUID.fromString(owner.get("userId").asText());
    }

    private JsonNode register(String role) throws Exception {
        JsonNode result =
                call(
                        "POST",
                        "/auth/register",
                        Map.of(
                                "fullName",
                                "Push test",
                                "email",
                                UUID.randomUUID() + "@example.com",
                                "password",
                                "PushTestPassword123",
                                "role",
                                role,
                                "preferredLanguage",
                                "en"),
                        null,
                        201);
        users.add(id(result));
        jdbc.update("update users set email_verified=true where id=?", id(result));
        return result;
    }

    private JsonNode call(String method, String path, Object body, JsonNode owner, int expected)
            throws Exception {
        var request =
                HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + path))
                        .header("Content-Type", "application/json");
        if (owner != null)
            request.header("Authorization", "Bearer " + owner.get("accessToken").asText());
        var response =
                client.send(
                        request.method(
                                        method,
                                        body == null
                                                ? HttpRequest.BodyPublishers.noBody()
                                                : HttpRequest.BodyPublishers.ofString(
                                                        json.writeValueAsString(body)))
                                .build(),
                        HttpResponse.BodyHandlers.ofString());
        assertThat(response.statusCode()).as(path + ": " + response.body()).isEqualTo(expected);
        return response.body().isBlank() ? json.nullNode() : json.readTree(response.body());
    }
}
