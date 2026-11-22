package dev.smart.medication.app.clinical;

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
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@IsolatedPostgresDatabase
class ClinicalApprovalIntegrationTest {
    @LocalServerPort private int port;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private JsonMapper json;
    @Autowired private PasswordEncoder passwords;
    private final HttpClient client = HttpClient.newHttpClient();
    private final List<UUID> accounts = new ArrayList<>();
    private static final String PASSWORD = "ClinicalPassword123";
    private JsonNode applicant, patient, otherPatient, admin;

    record Result(int status, JsonNode body) {}

    @BeforeEach
    void setup() throws Exception {
        applicant = register();
        patient = register();
        otherPatient = register();
        UUID adminId = UUID.randomUUID();
        String email = adminId + "@example.com";
        accounts.add(adminId);
        jdbc.update(
                "insert into users(id, full_name, email, password_hash, role, preferred_language,"
                        + " email_verified) values (?, 'Operator', ?, ?, 'admin', 'en', true)",
                adminId,
                email,
                passwords.encode(PASSWORD));
        admin = login(email);
    }

    @AfterEach
    void cleanup() {
        for (UUID id : accounts) {
            jdbc.update("delete from dose_records where patient_id = ?", id);
            jdbc.update("delete from prescriptions where patient_id = ?", id);
        }
        for (UUID id : accounts) jdbc.update("delete from users where id = ?", id);
        accounts.clear();
    }

    @Test
    void patientSearchRunsBeforePagingAndNeverSearchesUnsharedNames() throws Exception {
        JsonNode doctor = approve();
        for (int i = 0; i < 25; i++) {
            UUID user = UUID.randomUUID();
            accounts.add(user);
            jdbc.update(
                    "insert into users(id,full_name,email,password_hash,role,email_verified)"
                            + " values(?,?,?,'unused-test-hash','patient',true)",
                    user,
                    i == 0 ? "أحمد محمود 100%" : "Listed patient " + i,
                    user + "@example.com");
            jdbc.update(
                    "insert into"
                        + " doctor_patient_relations(id,doctor_user_id,patient_user_id,status,requested_at)"
                        + " values(?,?,?,'accepted',now() + (? * interval '1 minute'))",
                    UUID.randomUUID(),
                    id(doctor),
                    user,
                    i);
        }
        var first =
                call(
                                "GET",
                                "/api/doctor-patient-relations?status=accepted&limit=20",
                                null,
                                doctor,
                                200)
                        .body();
        assertThat(first.size()).isEqualTo(20);
        assertThat(first.toString()).doesNotContain("أحمد");
        String query = java.net.URLEncoder.encode("أحمد", java.nio.charset.StandardCharsets.UTF_8);
        var found =
                call(
                                "GET",
                                "/api/doctor-patient-relations?status=accepted&q="
                                        + query
                                        + "&limit=20",
                                null,
                                doctor,
                                200)
                        .body();
        assertThat(found.size()).isEqualTo(1);
        assertThat(found.get(0).get("patientName").asText()).isEqualTo("أحمد محمود 100%");
        assertThat(
                        call(
                                        "GET",
                                        "/api/doctor-patient-relations?status=accepted&q=LISTED&offset=20&limit=20",
                                        null,
                                        doctor,
                                        200)
                                .body()
                                .size())
                .isEqualTo(4);
        assertThat(
                        call("GET", "/api/doctor-patient-relations?q=%25", null, doctor, 200)
                                .body()
                                .size())
                .isEqualTo(1);
        jdbc.update("update users set full_name='Hidden person' where id=?", id(patient));
        jdbc.update(
                "insert into doctor_patient_relations(id,doctor_user_id,patient_user_id,status)"
                        + " values(?,?,?,'pending')",
                UUID.randomUUID(),
                id(doctor),
                id(patient));
        assertThat(
                        call("GET", "/api/doctor-patient-relations?q=Hidden", null, doctor, 200)
                                .body()
                                .isEmpty())
                .isTrue();
        jdbc.update(
                "update doctor_patient_relations set status='revoked' where doctor_user_id=? and"
                        + " patient_user_id=?",
                id(doctor),
                id(patient));
        assertThat(
                        call("GET", "/api/doctor-patient-relations?q=Hidden", null, doctor, 200)
                                .body()
                                .isEmpty())
                .isTrue();
        call("GET", "/api/doctor-patient-relations?q=Listed", null, patient, 403);
        call("GET", "/api/doctor-patient-relations?status=invalid", null, doctor, 400);
    }

    @Test
    void doctorRegistrationStartsRestrictedAndRequiresEmailVerification() throws Exception {
        JsonNode pending = registerAs("doctor", false);
        assertThat(pending.get("role").asText()).isEqualTo("doctor_pending");
        assertThat(pending.get("emailVerified").asBoolean()).isFalse();
        assertThat(login(email(pending)).get("role").asText()).isEqualTo("doctor_pending");
        for (String table : List.of("doctor_profiles", "patient_profiles")) {
            assertThat(
                            jdbc.queryForObject(
                                    "select count(*) from " + table + " where user_id = ?",
                                    Integer.class,
                                    id(pending)))
                    .isZero();
        }
        call("GET", "/api/doctor-applications/me", null, pending, 404);
        call(
                "POST",
                "/api/doctor-applications",
                Map.of("licenseNumber", "test-" + UUID.randomUUID(), "specialty", "Cardiology"),
                pending,
                403);
        call(
                "POST",
                "/api/doctor-patient-relations",
                Map.of("patientId", id(patient)),
                pending,
                403);
        call("POST", "/patients", Map.of("userId", id(pending)), pending, 403);
        call("POST", "/prescriptions", prescription(pending), pending, 403);
    }

    @Test
    void registeredDoctorCanSubmitWithoutLogoutButApprovalStillRevokesSessions() throws Exception {
        JsonNode pending = registerAs("doctor", true);
        JsonNode application =
                call(
                                "POST",
                                "/api/doctor-applications",
                                Map.of(
                                        "licenseNumber",
                                        "test-" + UUID.randomUUID(),
                                        "specialty",
                                        "Cardiology"),
                                pending,
                                201)
                        .body();
        call("GET", "/api/doctor-applications/me", null, pending, 200);
        call("GET", "/users", null, pending, 200);
        call("POST", "/prescriptions", prescription(pending), pending, 403);
        call(
                "POST",
                "/api/admin/doctor-applications/" + application.get("id").asText() + "/review",
                review(application, "approved"),
                pending,
                403);
        call(
                "POST",
                "/api/admin/doctor-applications/" + application.get("id").asText() + "/review",
                review(application, "approved"),
                admin,
                200);
        call("GET", "/users", null, pending, 401);
        JsonNode doctor = login(email(pending));
        assertThat(doctor.get("role").asText()).isEqualTo("doctor");
        call("POST", "/prescriptions", prescription(doctor), doctor, 403);
    }

    @Test
    void applicantCannotSelfApproveOrAccessTreatmentBeforeOperatorReview() throws Exception {
        JsonNode application = apply();
        call("GET", "/users", null, applicant, 401);
        JsonNode pending = login(email(applicant));
        assertThat(pending.get("role").asText()).isEqualTo("doctor_pending");
        call("GET", "/api/doctor-applications/me", null, pending, 200);
        call(
                "POST",
                "/api/admin/doctor-applications/" + application.get("id").asText() + "/review",
                review(application, "approved"),
                pending,
                403);
        call("POST", "/prescriptions", prescription(pending), pending, 403);
        assertThat(call("GET", "/doctors", null, patient, 200).body().toString())
                .doesNotContain(id(applicant).toString());
    }

    @Test
    void doctorRequestCreatesOnePatientNotificationAndAcceptanceResolvesIt() throws Exception {
        var doctor = approve();
        var relation =
                call(
                                "POST",
                                "/api/doctor-patient-relations",
                                Map.of("patientId", id(patient)),
                                doctor,
                                201)
                        .body();
        String relationId = relation.get("id").asText();
        assertThat(
                        call("GET", "/api/doctor-patient-relations/pending", null, patient, 200)
                                .body()
                                .get("count")
                                .asInt())
                .isEqualTo(1);
        assertThat(
                        call(
                                        "GET",
                                        "/api/doctor-patient-relations/pending",
                                        null,
                                        otherPatient,
                                        200)
                                .body()
                                .get("count")
                                .asInt())
                .isZero();
        call("GET", "/api/doctor-patient-relations/pending", null, doctor, 403);
        var inbox = call("GET", "/api/notifications", null, patient, 200).body();
        assertThat(inbox.size()).isEqualTo(1);
        assertThat(inbox.get(0).get("type").asText()).isEqualTo("doctor_request");
        assertThat(inbox.get(0).get("doctorRelationId").asText()).isEqualTo(relationId);
        call(
                "POST",
                "/api/doctor-patient-relations",
                Map.of("patientId", id(patient)),
                doctor,
                409);
        assertThat(call("GET", "/api/notifications", null, patient, 200).body().size())
                .isEqualTo(1);
        call(
                "GET",
                "/api/notifications/" + inbox.get(0).get("id").asText(),
                null,
                otherPatient,
                403);
        call("GET", "/api/doctor-patient-relations/" + relationId, null, otherPatient, 404);
        call("GET", "/api/doctor-patient-relations/" + relationId, null, patient, 200);
        call(
                "PUT",
                "/api/doctor-patient-relations/" + relationId,
                Map.of("status", "accepted"),
                patient,
                200);
        assertThat(
                        call("GET", "/api/notifications", null, patient, 200)
                                .body()
                                .get(0)
                                .get("read")
                                .asBoolean())
                .isTrue();
        assertThat(
                        call("GET", "/api/doctor-patient-relations/pending", null, patient, 200)
                                .body()
                                .get("count")
                                .asInt())
                .isZero();
    }

    @Test
    void approvalStillRequiresPatientAcceptanceAndRevocationRemovesAccess() throws Exception {
        JsonNode doctor = approve();
        call("POST", "/prescriptions", prescription(doctor), doctor, 403);
        JsonNode relation =
                call(
                                "POST",
                                "/api/doctor-patient-relations",
                                Map.of("patientId", id(patient)),
                                doctor,
                                201)
                        .body();
        String path = "/api/doctor-patient-relations/" + relation.get("id").asText();
        call("PUT", path, Map.of("status", "accepted"), doctor, 403);
        call("PUT", path, Map.of("status", "accepted"), otherPatient, 403);
        call("POST", "/prescriptions", prescription(doctor), doctor, 403);
        call("PUT", path, Map.of("status", "accepted"), patient, 200);
        JsonNode prescription =
                call("POST", "/prescriptions", prescription(doctor), doctor, 201).body();
        assertThat(
                        jdbc.queryForObject(
                                "select reminders_enabled from prescriptions where id=?",
                                Boolean.class,
                                UUID.fromString(prescription.get("id").asText())))
                .isFalse();
        call("GET", "/prescriptions/" + prescription.get("id").asText(), null, doctor, 200);
        call("PUT", path, Map.of("status", "revoked"), patient, 200);
        call("GET", "/prescriptions/" + prescription.get("id").asText(), null, doctor, 403);
        call("GET", "/prescriptions/" + prescription.get("id").asText(), null, patient, 200);
    }

    @Test
    void reviewCannotApproveCredentialsChangedSinceTheyWereLoaded() throws Exception {
        JsonNode first = apply();
        JsonNode pending = login(email(applicant));
        call(
                "POST",
                "/api/doctor-applications",
                Map.of("licenseNumber", "changed-" + UUID.randomUUID(), "specialty", "Neurology"),
                pending,
                201);
        call(
                "POST",
                "/api/admin/doctor-applications/" + first.get("id").asText() + "/review",
                review(first, "approved"),
                admin,
                409);
        assertThat(
                        jdbc.queryForObject(
                                "select role from users where id = ?", String.class, id(applicant)))
                .isEqualTo("doctor_pending");
    }

    @Test
    void administratorCanRevokeApprovalAndActionsAreAudited() throws Exception {
        JsonNode doctor = approve();
        call(
                "POST",
                "/api/admin/doctors/" + id(doctor) + "/revoke",
                Map.of("reason", "Credential no longer valid"),
                patient,
                403);
        call(
                "POST",
                "/api/admin/doctors/" + id(doctor) + "/revoke",
                Map.of("reason", "Credential no longer valid"),
                admin,
                200);
        call("GET", "/users", null, doctor, 401);
        assertThat(login(email(applicant)).get("role").asText()).isEqualTo("doctor_pending");
        List<String> events =
                jdbc.queryForList(
                        "select event_type from audit_events where target_user_id = ? order by"
                                + " occurred_at",
                        String.class,
                        id(doctor));
        assertThat(events)
                .contains(
                        "DOCTOR_APPLICATION_SUBMITTED",
                        "DOCTOR_APPLICATION_APPROVED",
                        "DOCTOR_APPROVAL_REVOKED");
        call("GET", "/api/admin/audit-events", null, patient, 403);
        call("GET", "/api/admin/audit-events?limit=10", null, admin, 200);
    }

    @Test
    void patientReportedVisitsAlsoPreventConversionToProfessionalAccount() throws Exception {
        call(
                "POST",
                "/api/patient-visits",
                Map.of(
                        "eventId",
                        UUID.randomUUID(),
                        "visitedOn",
                        java.time.LocalDate.now(java.time.ZoneId.of("Africa/Cairo")).toString(),
                        "reportedDoctor",
                        "Synthetic reported doctor"),
                applicant,
                200);
        call(
                "POST",
                "/api/doctor-applications",
                Map.of("licenseNumber", "test-" + UUID.randomUUID(), "specialty", "Cardiology"),
                applicant,
                409);
        assertThat(
                        jdbc.queryForObject(
                                "select role from users where id = ?", String.class, id(applicant)))
                .isEqualTo("patient");
    }

    @Test
    void existingPatientRecordsPreventConversionToProfessionalAccount() throws Exception {
        call("POST", "/patients", Map.of("userId", id(applicant)), applicant, 201);
        call(
                "POST",
                "/api/doctor-applications",
                Map.of("licenseNumber", "test-" + UUID.randomUUID(), "specialty", "Cardiology"),
                applicant,
                409);
        assertThat(
                        jdbc.queryForObject(
                                "select role from users where id = ?", String.class, id(applicant)))
                .isEqualTo("patient");
    }

    @Test
    void rejectionCanBeCorrectedAndResubmittedButPatientsCannotSeeOtherApplications()
            throws Exception {
        JsonNode application = apply();
        call(
                "POST",
                "/api/admin/doctor-applications/" + application.get("id").asText() + "/review",
                review(application, "rejected"),
                admin,
                200);
        JsonNode pending = login(email(applicant));
        JsonNode next =
                call(
                                "POST",
                                "/api/doctor-applications",
                                Map.of(
                                        "licenseNumber",
                                        "corrected-" + UUID.randomUUID(),
                                        "specialty",
                                        "Cardiology"),
                                pending,
                                201)
                        .body();
        assertThat(next.get("status").asText()).isEqualTo("pending");
        call("GET", "/api/doctor-applications/me", null, otherPatient, 404);
        call("GET", "/api/admin/doctor-applications", null, patient, 403);
    }

    private JsonNode approve() throws Exception {
        JsonNode application = apply();
        JsonNode pending = login(email(applicant));
        call(
                "POST",
                "/api/admin/doctor-applications/" + application.get("id").asText() + "/review",
                review(application, "approved"),
                admin,
                200);
        call("GET", "/users", null, pending, 401);
        JsonNode doctor = login(email(applicant));
        assertThat(doctor.get("role").asText()).isEqualTo("doctor");
        return doctor;
    }

    @Test
    void specialtySelectionIsCanonicalAndRejectsUnknownFreeText() throws Exception {
        call(
                "POST",
                "/api/doctor-applications",
                Map.of("licenseNumber", "CATALOG-QA", "specialty", "invented"),
                applicant,
                400);
        JsonNode application =
                call(
                                "POST",
                                "/api/doctor-applications",
                                Map.of("licenseNumber", "CATALOG-QA", "specialty", "قلب"),
                                applicant,
                                201)
                        .body();
        assertThat(application.get("specialty").asText()).isEqualTo("Cardiology");
    }

    private JsonNode apply() throws Exception {
        return call(
                        "POST",
                        "/api/doctor-applications",
                        Map.of(
                                "licenseNumber",
                                "license-" + UUID.randomUUID(),
                                "specialty",
                                "Cardiology"),
                        applicant,
                        201)
                .body();
    }

    private Map<String, Object> review(JsonNode application, String decision) {
        return Map.of(
                "decision",
                decision,
                "reason",
                "Credentials checked independently",
                "revision",
                application.get("revision").asInt());
    }

    private Map<String, Object> prescription(JsonNode doctor) {
        return Map.of("doctorId", id(doctor), "patientId", id(patient), "startDate", "2026-10-17");
    }

    private UUID id(JsonNode auth) {
        return UUID.fromString(auth.get("userId").asText());
    }

    private String email(JsonNode auth) {
        return jdbc.queryForObject("select email from users where id = ?", String.class, id(auth));
    }

    private JsonNode login(String email) throws Exception {
        return call("POST", "/auth/login", Map.of("email", email, "password", PASSWORD), null, 200)
                .body();
    }

    private JsonNode register() throws Exception {
        return registerAs("patient", true);
    }

    private JsonNode registerAs(String role, boolean verify) throws Exception {
        JsonNode auth =
                call(
                                "POST",
                                "/auth/register",
                                Map.of(
                                        "fullName",
                                        "Clinical Test",
                                        "email",
                                        UUID.randomUUID() + "@example.com",
                                        "password",
                                        PASSWORD,
                                        "role",
                                        role,
                                        "preferredLanguage",
                                        "en"),
                                null,
                                201)
                        .body();
        accounts.add(id(auth));
        if (verify) jdbc.update("update users set email_verified = true where id = ?", id(auth));
        return auth;
    }

    private Result call(String method, String path, Object body, JsonNode auth, int expected)
            throws Exception {
        var request =
                HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + path))
                        .header("Content-Type", "application/json");
        if (auth != null)
            request.header("Authorization", "Bearer " + auth.get("accessToken").asText());
        request.method(
                method,
                body == null
                        ? HttpRequest.BodyPublishers.noBody()
                        : HttpRequest.BodyPublishers.ofString(json.writeValueAsString(body)));
        var response = client.send(request.build(), HttpResponse.BodyHandlers.ofString());
        assertThat(response.statusCode())
                .as(
                        method
                                + " "
                                + path
                                + (response.statusCode() >= 400 ? ": " + response.body() : ""))
                .isEqualTo(expected);
        return new Result(
                response.statusCode(),
                response.body().isBlank() ? json.nullNode() : json.readTree(response.body()));
    }
}
