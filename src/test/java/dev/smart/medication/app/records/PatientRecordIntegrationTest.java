package dev.smart.medication.app.records;

import static org.assertj.core.api.Assertions.*;

import dev.smart.medication.app.support.IsolatedPostgresDatabase;
import java.net.URI;
import java.net.http.*;
import java.time.*;
import java.util.*;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.jdbc.core.JdbcTemplate;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@IsolatedPostgresDatabase
class PatientRecordIntegrationTest {
    @LocalServerPort int port;
    @Autowired JdbcTemplate jdbc;
    @Autowired JsonMapper json;
    JsonNode patient, other, doctor, caregiver;
    HttpClient client = HttpClient.newHttpClient();
    List<UUID> users = new ArrayList<>();
    LocalDate today = LocalDate.now(ZoneOffset.UTC);
    @BeforeEach
    void setup() throws Exception {
        patient = register("patient");
        other = register("patient");
        doctor = register("patient");
        caregiver = register("caregiver");
        jdbc.update("update users set role='doctor' where id=?", id(doctor));
        doctor = call("POST", "/auth/login",
            Map.of("email",
                jdbc.queryForObject("select email from users where id=?", String.class, id(doctor)),
                "password", "TestPassword123"),
            null, 200);
        jdbc.update("insert into patient_profiles(user_id,timezone) values (?,'UTC')", id(patient));
    }
    @AfterEach
    void cleanup() {
        for (UUID user : users) {
            jdbc.update("delete from dose_occurrences where patient_id=?", user);
            jdbc.update("delete from dose_records where patient_id=?", user);
            jdbc.update("delete from patient_visits where patient_id=?", user);
            jdbc.update("delete from prescriptions where patient_id=?", user);
        }
        for (UUID user : users) jdbc.update("delete from users where id=?", user);
    }
    Map<String, Object> plan(UUID event, String frequency) {
        return Map.of("eventId", event, "startDate", today.toString(), "reportedPrescriber",
            "Paper Doctor", "medication",
            Map.of("drugName", "Existing medicine", "dosage", "1 tablet", "instructions",
                "Copied instructions", "totalDays", 3, "schedules",
                List.of(Map.of("time", "23:59:00", "frequency", frequency, "days", List.of()))));
    }
    String create() throws Exception {
        return call("POST", "/api/personal-plans", plan(UUID.randomUUID(), "daily"), patient, 200)
            .get("prescriptionId")
            .asText();
    }
    void consent() {
        jdbc.update(
            "insert into doctor_patient_relations(id,doctor_user_id,patient_user_id,status) values(?,?,?,'accepted')",
            UUID.randomUUID(), id(doctor), id(patient));
        jdbc.update(
            "insert into caregiver_relations(id,caregiver_user_id,patient_user_id,status,can_receive_alerts) values(?,?,?,'accepted',false)",
            UUID.randomUUID(), id(caregiver), id(patient));
    }
    @Test
    void treatmentCardsExposeThePrescribingDoctorsSpecialtyWithinConsent() throws Exception {
        consent();
        jdbc.update("insert into doctor_profiles(user_id,specialty) values (?,?)", id(doctor), "قلب وأوعية دموية");
        UUID rx = UUID.randomUUID();
        jdbc.update("insert into prescriptions(id,patient_id,doctor_id,start_date,status) values(?,?,?,?,'active')",
                rx, id(patient), id(doctor), today);
        for (var reader : List.of(patient, doctor, caregiver)) {
            var record = call("GET", "/api/treatments/" + rx, null, reader, 200);
            assertThat(record.get("doctorSpecialty").asText()).isEqualTo("قلب وأوعية دموية");
            var page = call("GET", "/api/treatments?patientId=" + id(patient), null, reader, 200);
            assertThat(page.get(0).get("doctorSpecialty").asText()).isEqualTo("قلب وأوعية دموية");
        }
        call("GET", "/api/treatments/" + rx, null, other, 403);
        String personal = create();
        assertThat(call("GET", "/api/treatments/" + personal, null, patient, 200).get("doctorSpecialty").isNull()).isTrue();
    }

    @Test
    void personalPlansArePatientOwnedIdempotentAndSharedOnlyWithConsent() throws Exception {
        var body = plan(UUID.randomUUID(), "daily");
        var created = call("POST", "/api/personal-plans", body, patient, 200);
        assertThat(call("POST", "/api/personal-plans", body, patient, 200)).isEqualTo(created);
        String rx = created.get("prescriptionId").asText();
        var record = call("GET", "/api/treatments/" + rx, null, patient, 200);
        assertThat(record.get("source").asText()).isEqualTo("personal");
        assertThat(record.get("remindersEnabled").asBoolean()).isTrue();
        assertThat(record.get("doctorId").isNull()).isTrue();
        assertThat(record.get("reportedPrescriber").asText()).isEqualTo("Paper Doctor");
        assertThat(record.get("medications").get(0).get("totalDays").asInt()).isEqualTo(3);
        call("GET", "/api/treatments/" + rx, null, other, 403);
        call("GET", "/api/treatments/" + rx, null, doctor, 403);
        call("POST", "/api/personal-plans", plan(UUID.randomUUID(), "daily"), doctor, 403);
        consent();
        call("GET", "/api/treatments/" + rx, null, doctor, 200);
        call("GET", "/api/treatments/" + rx, null, caregiver, 200);
        call("POST", "/api/personal-plans/" + rx + "/archive", null, caregiver, 403);
        jdbc.update("update doctor_patient_relations set status='revoked' where patient_user_id=?",
            id(patient));
        call("GET", "/api/treatments/" + rx, null, doctor, 403);
    }
    @Test
    void personalRevisionPreservesTheOriginalAndRejectsStaleEdits() throws Exception {
        String original = create();
        var request = plan(UUID.randomUUID(), "daily");
        var result =
            call("POST", "/api/personal-plans/" + original + "/revisions", request, patient, 200);
        assertThat(
            call("POST", "/api/personal-plans/" + original + "/revisions", request, patient, 200))
            .isEqualTo(result);
        var revised = call(
            "GET", "/api/treatments/" + result.get("prescriptionId").asText(), null, patient, 200);
        assertThat(revised.get("replacesId").asText()).isEqualTo(original);
        assertThat(
            call("GET", "/api/treatments/" + original, null, patient, 200).get("status").asText())
            .isEqualTo("completed");
        call("POST", "/api/personal-plans/" + original + "/revisions",
            plan(UUID.randomUUID(), "daily"), patient, 409);
        call("POST", "/api/personal-plans/" + original + "/revisions",
            plan(UUID.randomUUID(), "daily"), other, 403);
    }
    @Test
    void archiveStopsFutureRemindersAndPreservesAcceptedHistory() throws Exception {
        String rx = create();
        var child = jdbc.queryForMap(
            "select m.id medication,s.id schedule from medications m join medication_schedules s on s.medication_id=m.id where m.prescription_id=?",
            UUID.fromString(rx));
        UUID past = UUID.randomUUID();
        jdbc.update(
            "insert into dose_occurrences(id,patient_id,prescription_id,medication_id,schedule_id,local_date,scheduled_at,timezone,drug_name,dosage,status) values(?,?,?,?,?,?,?,'UTC','Existing medicine','1 tablet','taken')",
            past, id(patient), UUID.fromString(rx), child.get("medication"), child.get("schedule"),
            today.minusDays(1), OffsetDateTime.now(ZoneOffset.UTC).minusDays(1));
        call("POST", "/api/personal-plans/" + rx + "/archive", null, patient, 200);
        call("POST", "/api/personal-plans/" + rx + "/archive", null, patient, 200);
        assertThat(call("GET", "/api/reminder-plan", null, patient, 200).get("rules").size())
            .isZero();
        assertThat(jdbc.queryForObject(
                       "select status from dose_occurrences where id=?", String.class, past))
            .isEqualTo("taken");
        assertThat(
            jdbc.queryForObject(
                "select count(*) from dose_occurrences where prescription_id=? and status='pending' and scheduled_at>now()",
                Integer.class, UUID.fromString(rx)))
            .isZero();
    }
    @Test
    void asNeededPlansHaveNoTimedRemindersAndValidationCannotForgeProvenance() throws Exception {
        String rx =
            call("POST", "/api/personal-plans", plan(UUID.randomUUID(), "as_needed"), patient, 200)
                .get("prescriptionId")
                .asText();
        assertThat(call("GET", "/api/reminder-plan", null, patient, 200).get("rules").size())
            .isZero();
        var bad = new HashMap<>(plan(UUID.randomUUID(), "daily"));
        bad.put("startDate", today.minusDays(1).toString());
        call("POST", "/api/personal-plans", bad, patient, 400);
        jdbc.update("update users set email_verified=false where id=?", id(patient));
        call("POST", "/api/personal-plans/" + rx + "/archive", null, patient, 403);
    }
    @Test
    void visitsArePatientReportedRetrySafeAndCannotLinkAnotherPatientsPrescription()
        throws Exception {
        String rx = create();
        var request = Map.of("eventId", UUID.randomUUID(), "visitedOn", today.toString(),
            "reportedDoctor", "Reported Doctor", "place", "Clinic", "notes", "Patient notes",
            "prescriptionId", rx);
        var visit = call("POST", "/api/patient-visits", request, patient, 200);
        assertThat(call("POST", "/api/patient-visits", request, patient, 200)).isEqualTo(visit);
        call("GET", "/api/patient-visits/" + visit.get("id").asText(), null, other, 403);
        call("POST", "/api/patient-visits", request, other, 403);
        var cross = new HashMap<>(request);
        cross.put("eventId", UUID.randomUUID());
        call("POST", "/api/patient-visits", cross, other, 403);
        var future = new HashMap<>(request);
        future.put("eventId", UUID.randomUUID());
        future.put("visitedOn", today.plusDays(1).toString());
        call("POST", "/api/patient-visits", future, patient, 400);
        consent();
        assertThat(
            call("GET", "/api/patient-visits?patientId=" + id(patient), null, doctor, 200).size())
            .isEqualTo(1);
        call("POST", "/api/patient-visits", cross, doctor, 403);
    }
    @Test
    void snapshotsCaptureAnAtomicAggregateAndRetainPriorClinicalDetails() throws Exception {
        String rx = create();
        var before = call("GET", "/api/treatments/" + rx + "/versions", null, patient, 200);
        assertThat(before.size()).isEqualTo(1);
        assertThat(before.get(0).get("snapshot").get("medications").size()).isEqualTo(1);
        assertThat(before.get(0).get("snapshot").get("medications").get(0).get("schedules").size())
            .isEqualTo(1);
        assertThat(before.get(0).get("actorId").asText()).isEqualTo(id(patient).toString());
        jdbc.update(
            "update medications set instructions='Changed instructions' where prescription_id=?",
            UUID.fromString(rx));
        var after = call("GET", "/api/treatments/" + rx + "/versions", null, patient, 200);
        assertThat(after.size()).isEqualTo(2);
        assertThat(after.get(1).get("snapshot")).isEqualTo(before.get(0).get("snapshot"));
        assertThat(
            after.get(0).get("snapshot").get("medications").get(0).get("instructions").asText())
            .isEqualTo("Changed instructions");
        call("GET", "/api/treatments/" + rx + "/versions", null, other, 403);
    }
    @Test
    void reportAggregatesRemainCompleteBeyondTheOccurrenceBrowserCap() throws Exception {
        String rx = create();
        UUID medication = jdbc.queryForObject(
            "select id from medications where prescription_id=?", UUID.class, UUID.fromString(rx));
        jdbc.update(
            "insert into medication_schedules(id,medication_id,scheduled_time,frequency,is_active,created_at,updated_at) select gen_random_uuid(),?,('00:00'::time+make_interval(mins=>n)),'as_needed',true,now(),now() from generate_series(1,501) n",
            medication);
        jdbc.update(
            "insert into dose_occurrences(id,patient_id,prescription_id,medication_id,schedule_id,local_date,scheduled_at,timezone,drug_name,dosage,status) select gen_random_uuid(),?,?,?,s.id,?,now()-interval '2 hours','UTC','Existing medicine','1 tablet','taken' from medication_schedules s where medication_id=? and frequency='as_needed'",
            id(patient), UUID.fromString(rx), medication, today, medication);
        var report = call("GET",
            "/api/dose-report?patientId=" + id(patient) + "&from=" + today + "&to=" + today, null,
            patient, 200);
        assertThat(report.get("summary").get("taken").asInt()).isEqualTo(501);
        assertThat(report.get("courses").get(0).get("counts").get("taken").asInt()).isEqualTo(501);
        assertThat(report.get("days").get(0).get("counts").get("taken").asInt()).isEqualTo(501);
        assertThat(call("GET",
                       "/api/dose-occurrences?patientId=" + id(patient) + "&from=" + today
                           + "&to=" + today,
                       null, patient, 200)
                       .size())
            .isEqualTo(500);
        call("GET", "/api/dose-report?patientId=" + id(patient) + "&from=" + today + "&to=" + today,
            null, other, 403);
    }
    @Test
    void caregiverChoicesRoundTripAndNamesRequireCurrentConsent() throws Exception {
        jdbc.update("update users set full_name='Private Patient Name' where id=?", id(patient));
        for (String type : List.of("family", "friend", "caregiver", "nurse", "other")) {
            var body = new HashMap<String, Object>();
            body.put("patientUserId", id(patient));
            body.put("caregiverUserId", id(caregiver));
            body.put("relationType", type);
            body.put("status", "pending");
            body.put("canReceiveAlerts", true);
            var created = call("POST", "/caregivers", body, caregiver, 201);
            String path = "/caregivers/" + created.get("id").asText();
            assertThat(created.get("patientName").asText()).isEmpty();
            assertThat(created.get("canReceiveAlerts").asBoolean()).isFalse();
            assertThat(call("GET", path, null, caregiver, 200).get("patientName").asText())
                .isEmpty();
            assertThat(call("GET", "/caregivers", null, caregiver, 200).toString())
                .doesNotContain("Private Patient Name");
            assertThat(call("GET", path, null, patient, 200).get("patientName").asText())
                .isEqualTo("Private Patient Name");
            body.put("status", "accepted");
            body.put("canReceiveAlerts", false);
            call("PUT", path, body, patient, 200);
            assertThat(call("GET", path, null, caregiver, 200).get("patientName").asText())
                .isEqualTo("Private Patient Name");
            assertThat(call("GET", path, null, caregiver, 200).get("relationType").asText())
                .isEqualTo(type);
            body.put("status", "revoked");
            call("PUT", path, body, patient, 200);
            assertThat(call("GET", path, null, caregiver, 200).get("patientName").asText())
                .isEmpty();
            call("DELETE", path, null, caregiver, 200);
        }
    }

    @Test
    void doctorRequestsCannotRevealThePatientNameBeforeApprovalOrAfterRevocation()
        throws Exception {
        jdbc.update("update users set full_name='Private Patient Name' where id=?", id(patient));
        var request = call(
            "POST", "/api/doctor-patient-relations", Map.of("patientId", id(patient)), doctor, 201);
        String path = "/api/doctor-patient-relations/" + request.get("id").asText();
        assertThat(request.get("patientName").asText()).isEmpty();
        assertThat(call("GET", "/api/doctor-patient-relations", null, doctor, 200).toString())
            .doesNotContain("Private Patient Name");
        assertThat(call("GET", "/api/doctor-patient-relations", null, patient, 200).toString())
            .contains("Private Patient Name");
        call("PUT", path, Map.of("status", "accepted"), patient, 200);
        assertThat(call("GET", "/api/doctor-patient-relations", null, doctor, 200).toString())
            .contains("Private Patient Name");
        call("PUT", path, Map.of("status", "revoked"), patient, 200);
        assertThat(call("GET", "/api/doctor-patient-relations", null, doctor, 200).toString())
            .doesNotContain("Private Patient Name");
    }

    private UUID id(JsonNode auth) {
        return UUID.fromString(auth.get("userId").asText());
    }
    private JsonNode register(String role) throws Exception {
        var auth = call("POST", "/auth/register",
            Map.of("fullName", "Record Test", "email", UUID.randomUUID() + "@example.com",
                "password", "TestPassword123", "role", role, "preferredLanguage", "en"),
            null, 201);
        users.add(id(auth));
        jdbc.update("update users set email_verified=true where id=?", id(auth));
        return auth;
    }
    private JsonNode call(String method, String path, Object body, JsonNode auth, int expected)
        throws Exception {
        var request = HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + path))
                          .header("Content-Type", "application/json");
        if (auth != null)
            request.header("Authorization", "Bearer " + auth.get("accessToken").asText());
        var response = client.send(request
                                       .method(method,
                                           body == null ? HttpRequest.BodyPublishers.noBody()
                                                        : HttpRequest.BodyPublishers.ofString(
                                                            json.writeValueAsString(body)))
                                       .build(),
            HttpResponse.BodyHandlers.ofString());
        assertThat(response.statusCode()).as(path + ": " + response.body()).isEqualTo(expected);
        return response.body().isBlank() ? json.nullNode() : json.readTree(response.body());
    }
}
