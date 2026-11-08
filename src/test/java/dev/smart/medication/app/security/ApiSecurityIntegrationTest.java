package dev.smart.medication.app.security;

import static org.assertj.core.api.Assertions.assertThat;

import dev.smart.medication.app.support.IsolatedPostgresDatabase;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@IsolatedPostgresDatabase
class ApiSecurityIntegrationTest {
    private static final String PASSWORD = "ReviewPass123";
    @LocalServerPort private int port;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private PasswordEncoder passwords;
    @Autowired private JwtEncoder encoder;
    @Autowired private JsonMapper json;
    private final HttpClient client = HttpClient.newHttpClient();
    private final List<UUID> accounts = new ArrayList<>();
    private Account patientA, patientB, doctorA, doctorB, caregiver;
    private Graph a, b;
    private UUID relation;

    record Account(UUID id, String email, String role, String token) {}

    record Graph(
            UUID profile,
            UUID prescription,
            UUID medication,
            UUID schedule,
            UUID day,
            UUID box,
            UUID compartment,
            UUID log,
            UUID dose,
            UUID report,
            UUID notification,
            UUID device) {}

    record Result(int status, JsonNode body) {}

    @BeforeEach
    void seedIndependentAccountsAndRecords() {
        String hash = passwords.encode(PASSWORD);
        patientA = account("patient", hash);
        patientB = account("patient", hash);
        doctorA = account("doctor", hash);
        doctorB = account("doctor", hash);
        caregiver = account("caregiver", hash);
        a = graph(patientA, doctorA);
        b = graph(patientB, doctorB);
        relation = UUID.randomUUID();
        jdbc.update(
                """
                insert into caregiver_relations(id, caregiver_user_id, patient_user_id, status)
                values (?, ?, ?, 'pending')
                """,
                relation,
                caregiver.id(),
                patientB.id());
    }

    @AfterEach
    void removeOnlyThisTestsRecords() {
        for (Account patient : List.of(patientA, patientB)) {
            jdbc.update("delete from dose_records where patient_id = ?", patient.id());
            jdbc.update("delete from adherence_reports where patient_id = ?", patient.id());
            jdbc.update("delete from prescriptions where patient_id = ?", patient.id());
            jdbc.update("delete from smart_boxes where patient_id = ?", patient.id());
        }
        for (UUID id : accounts) {
            jdbc.update("delete from users where id = ?", id);
        }
        accounts.clear();
    }

    @Test
    void allBusinessCollectionsRequireAuthentication() throws Exception {
        for (String path : resources(a).keySet()) {
            expect("GET", path, null, null, 401);
        }
        expect("GET", "/users", null, null, 401);
        expect("GET", "/caregivers", null, null, 401);
        expect("GET", "/doctors", null, null, 401);
    }

    @Test
    void publicRegistrationCannotGrantDoctorAuthorityOrUseUsersCreationRoute() throws Exception {
        Map<String, Object> request = registration("doctor");
        Result pending = expect("POST", "/auth/register", request, null, 201);
        UUID pendingId = UUID.fromString(pending.body().get("userId").asText());
        accounts.add(pendingId);
        assertThat(pending.body().get("role").asText()).isEqualTo("doctor_pending");
        assertThat(
                        jdbc.queryForObject(
                                "select role from users where id = ?", String.class, pendingId))
                .isEqualTo("doctor_pending");
        for (String forbidden : List.of("admin", "doctor_pending")) {
            expect("POST", "/auth/register", registration(forbidden), null, 400);
        }
        expect("POST", "/users", registration("patient"), patientA, 403);
        for (String role : List.of("patient", "caregiver")) {
            Result registered = expect("POST", "/auth/register", registration(role), null, 201);
            accounts.add(UUID.fromString(registered.body().get("userId").asText()));
            assertThat(registered.body().get("role").asText()).isEqualTo(role);
        }
    }

    @Test
    void usersArePrivateAndCannotChangeOthersCredentialsOrRoles() throws Exception {
        Result ownList = expect("GET", "/users", null, patientA, 200);
        assertThat(ownList.body().size()).isEqualTo(1);
        assertThat(ownList.body().get(0).get("id").asText()).isEqualTo(patientA.id().toString());
        expect("GET", "/users/" + patientB.id(), null, patientA, 403);
        expect("GET", "/users/email/" + patientB.email(), null, patientA, 403);
        expect("PUT", "/users/" + patientB.id(), profile(patientB), patientA, 403);
        expect(
                "PUT",
                "/users/" + patientB.id() + "/password",
                Map.of("currentPassword", PASSWORD, "newPassword", "OtherPass123"),
                patientA,
                403);
        expect("DELETE", "/users/" + patientB.id(), null, patientA, 403);
        assertThat(
                        jdbc.queryForObject(
                                "select role from users where id = ?", String.class, patientB.id()))
                .isEqualTo("patient");
        expect(
                "POST",
                "/auth/login",
                Map.of("email", patientB.email(), "password", PASSWORD),
                null,
                200);
    }

    @ParameterizedTest
    @ValueSource(strings = {"role", "password", "active", "isActive"})
    void profileUpdatesRejectPrivilegedAndMisspelledFields(String field) throws Exception {
        Map<String, Object> request = new LinkedHashMap<>(profile(patientA));
        request.put(field, field.contains("ctive") ? false : "doctor");
        expect("PUT", "/users/" + patientA.id(), request, patientA, 400);
        assertThat(
                        jdbc.queryForObject(
                                "select role from users where id = ?", String.class, patientA.id()))
                .isEqualTo("patient");
    }

    @Test
    void profileUpdateNormalizesEmailAndRejectsDuplicates() throws Exception {
        Map<String, Object> request = new LinkedHashMap<>(profile(patientA));
        request.put("email", patientA.email().toUpperCase(Locale.ROOT));
        Result updated = expect("PUT", "/users/" + patientA.id(), request, patientA, 200);
        assertThat(updated.body().get("email").asText()).isEqualTo(patientA.email());
        request.put("email", patientB.email());
        expect("PUT", "/users/" + patientA.id(), request, patientA, 409);
    }

    @Test
    void passwordChangeRequiresCurrentPasswordAndPreservesRole() throws Exception {
        expect(
                "PUT",
                "/users/" + patientA.id() + "/password",
                Map.of("currentPassword", "WrongPass123", "newPassword", "NewPassword123"),
                patientA,
                401);
        expect(
                "PUT",
                "/users/" + patientA.id() + "/password",
                Map.of("currentPassword", PASSWORD, "newPassword", "NewPassword123"),
                patientA,
                204);
        expect("GET", "/users", null, patientA, 401);
        expect(
                "POST",
                "/auth/login",
                Map.of("email", patientA.email(), "password", PASSWORD),
                null,
                401);
        Result login =
                expect(
                        "POST",
                        "/auth/login",
                        Map.of("email", patientA.email(), "password", "NewPassword123"),
                        null,
                        200);
        assertThat(login.body().get("role").asText()).isEqualTo("patient");
    }

    @Test
    void accountDeactivationDeletionAndRoleChangesInvalidateExistingTokens() throws Exception {
        jdbc.update("update users set is_active = false where id = ?", patientA.id());
        expect("GET", "/users", null, patientA, 401);
        jdbc.update("update users set role = 'patient' where id = ?", doctorA.id());
        expect("GET", "/users", null, doctorA, 401);
        jdbc.update("delete from users where id = ?", caregiver.id());
        expect("GET", "/users", null, caregiver, 401);
    }

    @Test
    void issuerSignatureAndUserClaimsAreValidated() throws Exception {
        var claims =
                JwtClaimsSet.builder()
                        .issuer("other-issuer")
                        .subject(patientA.email())
                        .issuedAt(Instant.now())
                        .expiresAt(Instant.now().plusSeconds(600))
                        .claim("userId", patientA.id().toString())
                        .claim("roles", List.of("PATIENT"))
                        .build();
        Account wrongIssuer =
                new Account(patientA.id(), patientA.email(), "patient", encode(claims));
        expect("GET", "/users", null, wrongIssuer, 401);
        Account invalidSignature =
                new Account(
                        patientA.id(), patientA.email(), "patient", patientA.token() + "invalid");
        expect("GET", "/users", null, invalidSignature, 401);
    }

    @ParameterizedTest
    @ValueSource(
            strings = {
                "/patients",
                "/prescriptions",
                "/medications",
                "/medication-schedules",
                "/schedule-days",
                "/api/smart-boxes",
                "/api/box-compartments",
                "/api/box-logs",
                "/api/dose-records",
                "/api/adherence-reports",
                "/api/notifications",
                "/api/user-devices"
            })
    void everyMedicalResourceDeniesCrossPatientReadUpdateAndDelete(String path) throws Exception {
        UUID foreign = resources(b).get(path);
        expect("GET", path + "/" + foreign, null, patientA, 403);
        expect("PUT", path + "/" + foreign, updateBody(path, patientB, doctorB, b), patientA, 403);
        expect("DELETE", path + "/" + foreign, null, patientA, 403);
    }

    @Test
    void collectionsOnlyReturnAuthorizedRecordsAndOwnReadsStillWork() throws Exception {
        for (var entry : resources(a).entrySet()) {
            Result list = expect("GET", entry.getKey(), null, patientA, 200);
            assertThat(list.body().size()).as(entry.getKey()).isEqualTo(1);
            assertThat(list.body().get(0).get("id").asText())
                    .isEqualTo(entry.getValue().toString());
            expect("GET", entry.getKey() + "/" + entry.getValue(), null, patientA, 200);
        }
        for (String path : List.of("/api/dose-records", "/api/adherence-reports")) {
            Result filtered =
                    expect("GET", path + "?patientId=" + patientB.id(), null, patientA, 200);
            assertThat(filtered.body().isEmpty()).isTrue();
        }
        for (String path : List.of("/api/notifications", "/api/user-devices")) {
            expect("GET", path + "?userId=" + patientB.id(), null, patientA, 403);
        }
    }

    @Test
    void onlyIssuingDoctorCanWriteTreatmentAndOwnersCannotBeReassigned() throws Exception {
        expect("POST", "/prescriptions", prescriptionBody(doctorB, patientA), doctorA, 403);
        expect(
                "POST",
                "/medications",
                Map.of("prescriptionId", a.prescription(), "drugName", "Drug", "dosage", "5 mg"),
                patientA,
                403);
        expect(
                "POST",
                "/medications",
                Map.of("prescriptionId", b.prescription(), "drugName", "Drug", "dosage", "5 mg"),
                doctorA,
                403);
        expect(
                "POST",
                "/medications",
                Map.of("prescriptionId", a.prescription(), "drugName", "Drug", "dosage", "5 mg"),
                doctorA,
                201);
        expect(
                "PUT",
                "/prescriptions/" + a.prescription(),
                prescriptionBody(doctorA, patientB),
                doctorA,
                403);
        expect(
                "PUT",
                "/medications/" + a.medication(),
                Map.of("prescriptionId", b.prescription(), "drugName", "Drug", "dosage", "5 mg"),
                doctorA,
                403);
        expect("GET", "/prescriptions/" + b.prescription(), null, doctorA, 403);
        Result list = expect("GET", "/prescriptions", null, doctorA, 200);
        assertThat(list.body().size()).isEqualTo(1);
    }

    @Test
    void onlyPatientCanAcceptCaregiverAndRevocationRemovesAccessImmediately() throws Exception {
        expect("GET", "/patients/" + b.profile(), null, caregiver, 403);
        assertThat(expect("GET", "/medications", null, caregiver, 200).body().isEmpty()).isTrue();
        expect("PUT", "/caregivers/" + relation, relationBody("accepted"), caregiver, 403);
        expect("PUT", "/caregivers/" + relation, relationBody("accepted"), patientA, 403);
        expect("PUT", "/caregivers/" + relation, relationBody("accepted"), patientB, 200);
        for (String path :
                List.of(
                        "/patients",
                        "/prescriptions",
                        "/medications",
                        "/api/dose-records",
                        "/api/adherence-reports",
                        "/api/smart-boxes")) {
            expect("GET", path + "/" + resources(b).get(path), null, caregiver, 200);
        }
        expect(
                "PUT",
                "/patients/" + b.profile(),
                updateBody("/patients", patientB, doctorB, b),
                caregiver,
                403);
        expect("DELETE", "/api/dose-records/" + b.dose(), null, caregiver, 403);
        expect("GET", "/api/notifications/" + b.notification(), null, caregiver, 403);
        expect("GET", "/api/user-devices/" + b.device(), null, caregiver, 403);
        expect("PUT", "/caregivers/" + relation, relationBody("revoked"), patientB, 200);
        expect("GET", "/patients/" + b.profile(), null, caregiver, 403);
        expect("GET", "/api/dose-records/" + b.dose(), null, caregiver, 403);
    }

    @Test
    void caregiverRequestsStartPendingAndCannotForgeOrReassignConsent() throws Exception {
        Map<String, Object> body =
                Map.of(
                        "caregiverUserId",
                        caregiver.id(),
                        "patientUserId",
                        patientA.id(),
                        "status",
                        "accepted");
        expect("POST", "/caregivers", body, caregiver, 400);
        body =
                Map.of(
                        "caregiverUserId",
                        caregiver.id(),
                        "patientUserId",
                        patientA.id(),
                        "canReceiveAlerts",
                        true);
        Result invite = expect("POST", "/caregivers", body, caregiver, 201);
        assertThat(invite.body().get("status").asText()).isEqualTo("pending");
        assertThat(invite.body().get("canReceiveAlerts").asBoolean()).isFalse();
        assertThat(invite.body().get("linkedAt").isNull()).isFalse();
        Map<String, Object> reassigned = new LinkedHashMap<>(relationBody("accepted"));
        reassigned.put("patientUserId", patientA.id());
        expect("PUT", "/caregivers/" + relation, reassigned, patientB, 403);
    }

    @Test
    void doseReferencesCannotMixPatientsSchedulesOrCompartments() throws Exception {
        Map<String, Object> body = new LinkedHashMap<>(doseBody(patientA, a));
        body.put("medicationId", b.medication());
        expect("POST", "/api/dose-records", body, patientA, 403);
        body = new LinkedHashMap<>(doseBody(patientA, a));
        body.put("scheduleId", b.schedule());
        expect("POST", "/api/dose-records", body, patientA, 403);
        body.remove("scheduleId");
        body.put("compartmentId", b.compartment());
        expect("POST", "/api/dose-records", body, patientA, 403);
        body.remove("compartmentId");
        body.put("confirmedBy", "hardware");
        expect("POST", "/api/dose-records", body, patientA, 400);
    }

    @Test
    void doseStatesArePreservedAndMissedDosesHaveNoTakenTimestamp() throws Exception {
        for (String status : List.of("pending", "unknown")) {
            Map<String, Object> body = new LinkedHashMap<>(doseBody(patientA, a));
            body.put("status", status);
            expect("POST", "/api/dose-records", body, patientA, 400);
        }
        Map<String, Object> late = new LinkedHashMap<>(doseBody(patientA, a));
        late.put("status", "late");
        Result taken = expect("POST", "/api/dose-records", late, patientA, 200);
        assertThat(taken.body().get("status").asText()).isEqualTo("late");
        assertThat(taken.body().get("takenAt").isNull()).isFalse();
        Map<String, Object> missed = new LinkedHashMap<>(doseBody(patientA, a));
        missed.put("status", "missed");
        Result result = expect("POST", "/api/dose-records", missed, patientA, 200);
        assertThat(result.body().get("takenAt").isNull()).isTrue();
    }

    @Test
    void reportAndDeviceCreationHaveWorkingAuditingAndEnforceOwnership() throws Exception {
        Result device =
                expect(
                        "POST",
                        "/api/user-devices",
                        Map.of(
                                "userId",
                                patientA.id(),
                                "fcmToken",
                                UUID.randomUUID().toString(),
                                "deviceType",
                                "android"),
                        patientA,
                        200);
        assertThat(device.body().get("createdAt").isNull()).isFalse();
        assertThat(device.body().get("active").asBoolean()).isTrue();
        Map<String, Object> report =
                Map.of(
                        "patientId",
                        patientA.id(),
                        "prescriptionId",
                        a.prescription(),
                        "reportDate",
                        "2026-10-17",
                        "adherencePercentage",
                        85);
        expect("POST", "/api/adherence-reports", report, patientA, 403);
        Result created = expect("POST", "/api/adherence-reports", report, doctorA, 200);
        assertThat(created.body().get("generatedAt").isNull()).isFalse();
    }

    @Test
    void notificationsArePrivateAndOnlyReadStateCanBeChanged() throws Exception {
        expect(
                "POST",
                "/api/notifications",
                Map.of("userId", patientB.id(), "title", "Forged", "type", "system"),
                patientA,
                405);
        Result read =
                expect(
                        "PUT",
                        "/api/notifications/" + a.notification(),
                        Map.of("read", true),
                        patientA,
                        200);
        assertThat(read.body().get("read").asBoolean()).isTrue();
        assertThat(read.body().get("readAt").isNull()).isFalse();
        expect(
                "PUT",
                "/api/notifications/" + a.notification(),
                Map.of("read", true, "userId", patientB.id()),
                patientA,
                400);
    }

    @Test
    void smartBoxCreationReturnsPersistedTimestampAndDuplicatesAreConflicts() throws Exception {
        String serial = "test-" + UUID.randomUUID();
        Map<String, Object> body =
                Map.of(
                        "patientId",
                        patientA.id(),
                        "deviceSerialNumber",
                        serial,
                        "registeredAt",
                        "2020-01-01T10:00:00Z");
        Result created = expect("POST", "/api/smart-boxes", body, patientA, 200);
        Result loaded =
                expect(
                        "GET",
                        "/api/smart-boxes/" + created.body().get("id").asText(),
                        null,
                        patientA,
                        200);
        Instant first = Instant.parse(created.body().get("registeredAt").asText());
        Instant second = Instant.parse(loaded.body().get("registeredAt").asText());
        assertThat(first.truncatedTo(ChronoUnit.MILLIS))
                .isEqualTo(second.truncatedTo(ChronoUnit.MILLIS));
        assertThat(first).isBetween(Instant.now().minusSeconds(60), Instant.now().plusSeconds(5));
        Result duplicate = expect("POST", "/api/smart-boxes", body, patientA, 409);
        assertThat(duplicate.body().toString())
                .doesNotContain(
                        "INSERT", "smart_boxes_device_serial_number_key", "Failing row", serial);
    }

    @Test
    void invalidInputMissingResourcesAndDatabaseConflictsDoNotBecomeLeaky500s() throws Exception {
        expect("GET", "/medications/" + UUID.randomUUID(), null, patientA, 404);
        expect("GET", "/medications/not-a-uuid", null, patientA, 400);
        Result conflict =
                expect("POST", "/patients", Map.of("userId", patientA.id()), patientA, 409);
        assertThat(conflict.body().toString())
                .doesNotContain("SQL", "Failing row", "patient_profiles");
        Map<String, Object> unicode = registration("patient");
        unicode.put("password", "ع".repeat(40));
        expect("POST", "/auth/register", unicode, null, 400);
        expect(
                "POST",
                "/auth/login",
                Map.of("email", patientA.email(), "password", "WrongPass123"),
                null,
                401);
    }

    @ParameterizedTest
    @ValueSource(
            strings = {
                "/patients",
                "/prescriptions",
                "/medications",
                "/medication-schedules",
                "/schedule-days",
                "/api/smart-boxes",
                "/api/box-compartments",
                "/api/box-logs",
                "/api/dose-records",
                "/api/adherence-reports",
                "/api/user-devices"
            })
    void creationCannotUseAnotherPatientsOrDoctorsParentIds(String path) throws Exception {
        expect("POST", path, updateBody(path, patientB, doctorB, b), patientA, 403);
    }

    @Test
    void legitimateDoctorTreatmentUpdatesAndPatientDeviceUpdatesStillWork() throws Exception {
        for (String path :
                List.of(
                        "/prescriptions",
                        "/medications",
                        "/medication-schedules",
                        "/schedule-days")) {
            expect(
                    "PUT",
                    path + "/" + resources(a).get(path),
                    updateBody(path, patientA, doctorA, a),
                    doctorA,
                    200);
        }
        expect(
                "PUT",
                "/patients/" + a.profile(),
                updateBody("/patients", patientA, doctorA, a),
                patientA,
                200);
        expect(
                "PUT",
                "/api/user-devices/" + a.device(),
                updateBody("/api/user-devices", patientA, doctorA, a),
                patientA,
                200);
        expect("GET", "/patients/" + a.profile(), null, doctorA, 200);
        UUID profileId = UUID.randomUUID();
        jdbc.update(
                "insert into doctor_profiles(id, user_id, specialty) values (?, ?, 'Test')",
                profileId,
                doctorA.id());
        String id = profileId.toString();
        expect("GET", "/doctors/" + id, null, patientA, 200);
        expect("PUT", "/doctors/" + id, Map.of("userId", doctorA.id()), doctorB, 403);
        expect("DELETE", "/doctors/" + id, null, doctorB, 405);
    }

    @Test
    void collectionWindowsAreBoundedAndKeepOwnershipWhenPaginating() throws Exception {
        for (int i = 0; i < 5; i++)
            jdbc.update(
                    "insert into notifications(id,user_id,type,title,message,created_at) values"
                            + " (?,?,'system','Window test','Window test',now())",
                    UUID.randomUUID(),
                    patientA.id());
        JsonNode all = expect("GET", "/api/notifications?limit=100", null, patientA, 200).body();
        JsonNode page =
                expect("GET", "/api/notifications?limit=1&offset=1", null, patientA, 200).body();
        assertThat(page.size()).isEqualTo(1);
        assertThat(page.get(0)).isEqualTo(all.get(1));
        expect("GET", "/api/notifications?limit=101", null, patientA, 400);
        expect("GET", "/api/notifications?offset=-1", null, patientA, 400);
    }

    @Test
    void clinicianTreatmentCreationIsAtomicConsentCheckedAndIdempotent() throws Exception {
        UUID event = UUID.randomUUID();
        Map<String, Object> body =
                Map.of(
                        "eventId",
                        event,
                        "patientId",
                        patientA.id(),
                        "startDate",
                        java.time.LocalDate.now().toString(),
                        "medications",
                        List.of(
                                Map.of(
                                        "drugName",
                                        "Treatment command test",
                                        "dosage",
                                        "5 mg",
                                        "schedules",
                                        List.of(
                                                Map.of(
                                                        "time",
                                                        "09:00:00",
                                                        "frequency",
                                                        "daily",
                                                        "days",
                                                        List.of())))));
        expect("POST", "/api/treatments", body, patientA, 403);
        expect("POST", "/api/treatments", body, doctorB, 403);
        JsonNode first = expect("POST", "/api/treatments", body, doctorA, 200).body();
        assertThat(expect("POST", "/api/treatments", body, doctorA, 200).body()).isEqualTo(first);
        assertThat(
                        jdbc.queryForObject(
                                "select count(*) from medications where drug_name = 'Treatment"
                                        + " command test' and prescription_id = ?",
                                Integer.class,
                                UUID.fromString(first.get("prescriptionId").asText())))
                .isEqualTo(1);
        Map<String, Object> changed = new java.util.HashMap<>(body);
        changed.put("diagnosis", "Changed");
        expect("POST", "/api/treatments", changed, doctorA, 409);
        changed.put("eventId", UUID.randomUUID());
        changed.put("endDate", java.time.LocalDate.now().minusDays(1).toString());
        expect("POST", "/api/treatments", changed, doctorA, 400);
    }

    @Test
    void oversizedJsonIsRejectedBeforeDeserializationIncludingChunkedBodies() throws Exception {
        byte[] bytes =
                ("{\"email\":\"" + "x".repeat(270000) + "\"}")
                        .getBytes(java.nio.charset.StandardCharsets.UTF_8);
        for (var publisher :
                List.of(
                        HttpRequest.BodyPublishers.ofByteArray(bytes),
                        HttpRequest.BodyPublishers.ofInputStream(
                                () -> new java.io.ByteArrayInputStream(bytes)))) {
            var request =
                    HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + "/auth/login"))
                            .header("Content-Type", "application/json")
                            .POST(publisher)
                            .build();
            assertThat(client.send(request, HttpResponse.BodyHandlers.ofString()).statusCode())
                    .isEqualTo(413);
        }
    }

    @Test
    void completeTreatmentPagesKeepMedicationChildrenAndPatientScopeTogether() throws Exception {
        UUID extra = UUID.randomUUID();
        jdbc.update(
                "insert into medications(id,prescription_id,drug_name,dosage,created_at,updated_at)"
                    + " values(?,?,'Second medicine','10 mg',now(),now())",
                extra,
                a.prescription());
        String path = "/api/treatments?patientId=" + patientA.id() + "&limit=1";
        JsonNode page = expect("GET", path, null, patientA, 200).body();
        assertThat(page.size()).isEqualTo(1);
        assertThat(page.get(0).get("medications").size()).isEqualTo(2);
        expect("GET", path, null, patientB, 403);
        expect("GET", path, null, doctorA, 200);
        expect("GET", path, null, doctorB, 403);
        expect("GET", "/patients/by-user/" + patientA.id(), null, patientA, 200);
        expect("GET", "/patients/by-user/" + patientA.id(), null, patientB, 403);
        jdbc.update(
                "update prescriptions set start_date=current_date-10,end_date=current_date-1 where"
                    + " id=?",
                a.prescription());
        JsonNode ended = expect("GET", path, null, patientA, 200).body();
        for (JsonNode drug : ended.get(0).get("medications"))
            assertThat(drug.get("assignable").asBoolean()).isFalse();
    }

    private Result expect(String method, String path, Object body, Account account, int status)
            throws Exception {
        HttpRequest.Builder request =
                HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + path))
                        .header("Content-Type", "application/json");
        if (account != null) request.header("Authorization", "Bearer " + account.token());
        request.method(
                method,
                body == null
                        ? HttpRequest.BodyPublishers.noBody()
                        : HttpRequest.BodyPublishers.ofString(json.writeValueAsString(body)));
        HttpResponse<String> response =
                client.send(request.build(), HttpResponse.BodyHandlers.ofString());
        assertThat(response.statusCode())
                .as(method + " " + path + ": " + response.body())
                .isEqualTo(status);
        return new Result(
                response.statusCode(),
                response.body().isBlank() ? json.nullNode() : json.readTree(response.body()));
    }

    private Account account(String role, String hash) {
        UUID id = UUID.randomUUID();
        String email = "security-" + id + "@example.com";
        accounts.add(id);
        jdbc.update(
                "insert into users(id, full_name, email, password_hash, role, preferred_language,"
                        + " email_verified) values (?, 'Security Test', ?, ?, ?, 'en', true)",
                id,
                email,
                hash,
                role);
        UUID session = UUID.randomUUID();
        jdbc.update(
                "insert into auth_sessions(id, user_id, security_version, created_at, expires_at)"
                        + " values (?, ?, 0, now(), now() + interval '1 hour')",
                session,
                id);
        JwtClaimsSet claims =
                JwtClaimsSet.builder()
                        .issuer("smart-medication-app")
                        .subject(email)
                        .issuedAt(Instant.now())
                        .expiresAt(Instant.now().plusSeconds(3600))
                        .claim("userId", id.toString())
                        .claim("sid", session.toString())
                        .claim("ver", 0L)
                        .claim("roles", List.of(role.toUpperCase(Locale.ROOT)))
                        .build();
        return new Account(id, email, role, encode(claims));
    }

    private String encode(JwtClaimsSet claims) {
        return encoder.encode(
                        JwtEncoderParameters.from(
                                JwsHeader.with(MacAlgorithm.HS256).type("JWT").build(), claims))
                .getTokenValue();
    }

    private Graph graph(Account patient, Account doctor) {
        UUID profile = UUID.randomUUID(),
                prescription = UUID.randomUUID(),
                medication = UUID.randomUUID(),
                schedule = UUID.randomUUID(),
                day = UUID.randomUUID(),
                box = UUID.randomUUID(),
                compartment = UUID.randomUUID(),
                log = UUID.randomUUID(),
                dose = UUID.randomUUID(),
                report = UUID.randomUUID(),
                notification = UUID.randomUUID(),
                device = UUID.randomUUID();
        jdbc.update(
                "insert into doctor_patient_relations(id, doctor_user_id, patient_user_id, status,"
                        + " responded_at) values (?, ?, ?, 'accepted', now())",
                UUID.randomUUID(),
                doctor.id(),
                patient.id());
        jdbc.update(
                "insert into patient_profiles(id, user_id, medical_history) values (?, ?, 'Private"
                        + " history')",
                profile,
                patient.id());
        jdbc.update(
                "insert into prescriptions(id, doctor_id, patient_id, start_date) values (?, ?, ?,"
                        + " current_date)",
                prescription,
                doctor.id(),
                patient.id());
        jdbc.update(
                "insert into medications(id, prescription_id, drug_name, dosage, created_at,"
                        + " updated_at) values (?, ?, 'Drug', '5 mg', now(), now())",
                medication,
                prescription);
        jdbc.update(
                "insert into medication_schedules(id, medication_id, scheduled_time, frequency,"
                    + " created_at, updated_at) values (?, ?, '10:00:00', 'daily', now(), now())",
                schedule,
                medication);
        jdbc.update(
                "insert into schedule_days(id, schedule_id, day_of_week) values (?, ?, 1)",
                day,
                schedule);
        jdbc.update(
                "insert into smart_boxes(id, patient_id, device_serial, device_serial_number,"
                        + " is_paired, created_at) values (?, ?, ?, ?, false, now())",
                box,
                patient.id(),
                box.toString(),
                box.toString());
        jdbc.update(
                "insert into box_compartments(id, box_id, medication_id, compartment_number) values"
                        + " (?, ?, ?, 1)",
                compartment,
                box,
                medication);
        jdbc.update(
                "insert into box_logs(id, compartment_id, event_type, event_time, triggered_by)"
                        + " values (?, ?, 'opened', now(), 'app')",
                log,
                compartment);
        jdbc.update(
                "insert into dose_records(id, medication_id, patient_id, schedule_id,"
                    + " compartment_id, scheduled_at, taken_at, status, confirmed_by) values (?, ?,"
                    + " ?, ?, ?, now(), now(), 'taken', 'app')",
                dose,
                medication,
                patient.id(),
                schedule,
                compartment);
        jdbc.update(
                "insert into adherence_reports(id, patient_id, prescription_id, report_date,"
                        + " adherence_percentage) values (?, ?, ?, current_date, 90)",
                report,
                patient.id(),
                prescription);
        jdbc.update(
                "insert into notifications(id, user_id, type, title, body, message, created_at)"
                        + " values (?, ?, 'system', 'Title', 'Body', 'Body', now())",
                notification,
                patient.id());
        jdbc.update(
                "insert into user_devices(id, user_id, fcm_token, device_type) values (?, ?, ?,"
                        + " 'android')",
                device,
                patient.id(),
                device.toString());
        return new Graph(
                profile,
                prescription,
                medication,
                schedule,
                day,
                box,
                compartment,
                log,
                dose,
                report,
                notification,
                device);
    }

    private Map<String, UUID> resources(Graph g) {
        return Map.ofEntries(
                Map.entry("/patients", g.profile()),
                Map.entry("/prescriptions", g.prescription()),
                Map.entry("/medications", g.medication()),
                Map.entry("/medication-schedules", g.schedule()),
                Map.entry("/schedule-days", g.day()),
                Map.entry("/api/smart-boxes", g.box()),
                Map.entry("/api/box-compartments", g.compartment()),
                Map.entry("/api/box-logs", g.log()),
                Map.entry("/api/dose-records", g.dose()),
                Map.entry("/api/adherence-reports", g.report()),
                Map.entry("/api/notifications", g.notification()),
                Map.entry("/api/user-devices", g.device()));
    }

    private Map<String, Object> updateBody(String path, Account patient, Account doctor, Graph g) {
        return switch (path) {
            case "/patients" -> Map.of("userId", patient.id());
            case "/prescriptions" -> prescriptionBody(doctor, patient);
            case "/medications" ->
                    Map.of(
                            "prescriptionId",
                            g.prescription(),
                            "drugName",
                            "Drug",
                            "dosage",
                            "5 mg");
            case "/medication-schedules" ->
                    Map.of(
                            "medicationId",
                            g.medication(),
                            "scheduledTime",
                            "10:00:00",
                            "frequency",
                            "daily");
            case "/schedule-days" -> Map.of("scheduleId", g.schedule(), "dayOfWeek", 1);
            case "/api/smart-boxes" ->
                    Map.of("patientId", patient.id(), "deviceSerialNumber", g.box().toString());
            case "/api/box-compartments" -> Map.of("boxId", g.box(), "compartmentNumber", 1);
            case "/api/box-logs" ->
                    Map.of(
                            "compartmentId",
                            g.compartment(),
                            "eventType",
                            "opened",
                            "triggeredBy",
                            "app");
            case "/api/dose-records" -> doseBody(patient, g);
            case "/api/adherence-reports" ->
                    Map.of(
                            "patientId",
                            patient.id(),
                            "prescriptionId",
                            g.prescription(),
                            "reportDate",
                            "2026-10-17",
                            "adherencePercentage",
                            90);
            case "/api/notifications" -> Map.of("read", true);
            case "/api/user-devices" ->
                    Map.of("userId", patient.id(), "fcmToken", g.device().toString());
            default -> throw new IllegalArgumentException(path);
        };
    }

    private Map<String, Object> registration(String role) {
        return new LinkedHashMap<>(
                Map.of(
                        "fullName",
                        "Security Test",
                        "email",
                        "security-" + UUID.randomUUID() + "@example.com",
                        "password",
                        PASSWORD,
                        "role",
                        role,
                        "preferredLanguage",
                        "en"));
    }

    private Map<String, Object> profile(Account account) {
        return Map.of(
                "fullName", "Updated Profile", "email", account.email(), "preferredLanguage", "en");
    }

    private Map<String, Object> prescriptionBody(Account doctor, Account patient) {
        return Map.of(
                "doctorId", doctor.id(), "patientId", patient.id(), "startDate", "2026-10-17");
    }

    private Map<String, Object> doseBody(Account patient, Graph graph) {
        return Map.of(
                "patientId",
                patient.id(),
                "medicationId",
                graph.medication(),
                "scheduledAt",
                "2026-10-17T10:00:00Z",
                "status",
                "taken");
    }

    private Map<String, Object> relationBody(String status) {
        return Map.of(
                "patientUserId",
                patientB.id(),
                "caregiverUserId",
                caregiver.id(),
                "status",
                status,
                "canReceiveAlerts",
                true);
    }
}
