package dev.smart.medication.app.doses;

import static org.assertj.core.api.Assertions.*;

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
import java.time.*;
import java.util.*;
import java.util.concurrent.*;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@IsolatedPostgresDatabase
class DoseOccurrenceIntegrationTest {
    @LocalServerPort int port;
    @Autowired JdbcTemplate jdbc;
    @Autowired JsonMapper json;
    @Autowired DosePlanner planner;
    @Autowired DoseLifecycle lifecycle;
    @Autowired dev.smart.medication.app.common.SecretCipher cipher;
    HttpClient client = HttpClient.newHttpClient();
    List<UUID> users = new ArrayList<>();
    JsonNode patient, other;
    UUID prescription, medication, schedule;
    LocalDate today = LocalDate.now(ZoneOffset.UTC);

    @BeforeEach
    void setup() throws Exception {
        patient = register("patient");
        other = register("patient");
        UUID doctor = UUID.randomUUID();
        users.add(doctor);
        jdbc.update(
                "insert into users(id,full_name,email,password_hash,role,email_verified) values"
                        + " (?,'Test Doctor',?,'not-a-login','doctor',true)",
                doctor,
                doctor + "@example.com");
        jdbc.update("insert into patient_profiles(user_id,timezone) values (?,'UTC')", id(patient));
        prescription = UUID.randomUUID();
        medication = UUID.randomUUID();
        schedule = UUID.randomUUID();
        jdbc.update(
                "insert into prescriptions(id,doctor_id,patient_id,start_date,reminders_enabled) values (?,?,?,?,true)",
                prescription,
                doctor,
                id(patient),
                today.minusDays(10));
        jdbc.update(
                "insert into medications(id,prescription_id,drug_name,dosage,created_at,updated_at)"
                        + " values (?,?,'Test Drug','5 mg',now(),now())",
                medication,
                prescription);
        jdbc.update(
                "insert into"
                    + " medication_schedules(id,medication_id,scheduled_time,frequency,created_at,updated_at,planning_starts_at)"
                    + " values (?,?,'10:00','daily',now(),now(),now()-interval '10 days')",
                schedule,
                medication);
    }

    @AfterEach
    void cleanup() {
        // Linked canonical dose records are removed after their occurrences, preserving FK
        // integrity.
        for (UUID user : users) {
            jdbc.update("delete from dose_occurrences where patient_id = ?", user);
            jdbc.update("delete from dose_records where patient_id = ?", user);
            jdbc.update("delete from prescriptions where patient_id = ?", user);
            jdbc.update("delete from users where id = ?", user);
        }
    }

    @Test
    void materializationIsIdempotentAndRespectsFrequencyAndTreatmentDates() {
        planner.plan(id(patient), today, today.plusDays(3));
        planner.plan(id(patient), today, today.plusDays(3));
        assertThat(count()).isEqualTo(4);
        jdbc.update(
                "update medication_schedules set frequency = 'specific_days' where id = ?",
                schedule);
        jdbc.update(
                "insert into schedule_days(schedule_id, day_of_week) values (?,?)",
                schedule,
                today.plusDays(1).getDayOfWeek().getValue());
        planner.plan(id(patient), today, today.plusDays(3));
        assertThat(
                        jdbc.queryForObject(
                                "select count(*) from dose_occurrences where schedule_id = ? and"
                                        + " local_date > ? and status = 'pending'",
                                Integer.class,
                                schedule,
                                today))
                .isEqualTo(1);
        jdbc.update("update prescriptions set end_date = ? where id = ?", today, prescription);
        planner.plan(id(patient), today, today.plusDays(3));
        assertThat(
                        jdbc.queryForObject(
                                "select count(*) from dose_occurrences where schedule_id = ? and"
                                        + " local_date > ? and status = 'pending'",
                                Integer.class,
                                schedule,
                                today))
                .isZero();
    }

    @Test
    void daylightSavingProducesOneOccurrenceWithDocumentedGapAndOverlapPolicy() {
        ZoneId berlin = ZoneId.of("Europe/Berlin");
        assertThat(DosePlanner.resolve(LocalDate.of(2026, 3, 29), LocalTime.of(2, 30), berlin))
                .isEqualTo(OffsetDateTime.parse("2026-03-29T03:30:00+02:00"));
        assertThat(DosePlanner.resolve(LocalDate.of(2026, 10, 25), LocalTime.of(2, 30), berlin))
                .isEqualTo(OffsetDateTime.parse("2026-10-25T02:30:00+02:00"));
        jdbc.update(
                "update patient_profiles set timezone = 'Europe/Berlin' where user_id = ?",
                id(patient));
        jdbc.update(
                "update prescriptions set start_date = '2026-01-01', end_date = null where id = ?",
                prescription);
        jdbc.update(
                "update medication_schedules set scheduled_time = '02:30', planning_starts_at ="
                        + " '2026-01-01T00:00Z' where id = ?",
                schedule);
        planner.plan(id(patient), LocalDate.of(2026, 10, 25), LocalDate.of(2026, 10, 25));
        planner.plan(id(patient), LocalDate.of(2026, 10, 25), LocalDate.of(2026, 10, 25));
        assertThat(count()).isEqualTo(1);
    }

    @Test
    void confirmationsAreIdempotentAndCannotCrossAccountBoundaries() throws Exception {
        UUID occurrence = due(10);
        var body = Map.of("eventId", UUID.randomUUID(), "status", "taken");
        call("POST", "/api/dose-occurrences/" + occurrence + "/confirm", body, other, 403);
        JsonNode first =
                call(
                        "POST",
                        "/api/dose-occurrences/" + occurrence + "/confirm",
                        body,
                        patient,
                        200);
        JsonNode second =
                call(
                        "POST",
                        "/api/dose-occurrences/" + occurrence + "/confirm",
                        body,
                        patient,
                        200);
        assertThat(second).isEqualTo(first);
        assertThat(first.get("status").asText()).isEqualTo("taken");
        assertThat(
                        jdbc.queryForObject(
                                "select count(*) from dose_records where patient_id = ?",
                                Integer.class,
                                id(patient)))
                .isEqualTo(1);
        call(
                "POST",
                "/api/dose-occurrences/" + occurrence + "/confirm",
                Map.of("eventId", body.get("eventId"), "status", "skipped"),
                patient,
                409);
        call(
                "POST",
                "/api/dose-occurrences/" + occurrence + "/confirm",
                Map.of("eventId", UUID.randomUUID(), "status", "taken"),
                patient,
                409);
        call(
                "DELETE",
                "/api/dose-records/" + first.get("doseRecordId").asText(),
                null,
                patient,
                409);
    }

    @Test
    void competingConfirmationsProduceOnlyOneClinicalRecord() throws Exception {
        UUID occurrence = due(10);
        CountDownLatch start = new CountDownLatch(1);
        try (var pool = Executors.newVirtualThreadPerTaskExecutor()) {
            Callable<Integer> task =
                    () -> {
                        start.await();
                        return raw(
                                        "POST",
                                        "/api/dose-occurrences/" + occurrence + "/confirm",
                                        Map.of("eventId", UUID.randomUUID(), "status", "taken"),
                                        patient)
                                .statusCode();
                    };
            var one = pool.submit(task);
            var two = pool.submit(task);
            start.countDown();
            assertThat(List.of(one.get(), two.get())).containsExactlyInAnyOrder(200, 409);
        }
        assertThat(
                        jdbc.queryForObject(
                                "select count(*) from dose_records where patient_id = ?",
                                Integer.class,
                                id(patient)))
                .isEqualTo(1);
    }

    @Test
    void remindersAndMissedDoseAlertsAreDeduplicatedAndRequireCaregiverConsent() throws Exception {
        UUID occurrence = due(10);
        JsonNode caregiver = register("caregiver");
        jdbc.update(
                "insert into"
                    + " caregiver_relations(caregiver_user_id,patient_user_id,status,can_receive_alerts)"
                    + " values (?,?,'accepted',true)",
                id(caregiver),
                id(patient));
        lifecycle.processPatient(id(patient));
        lifecycle.processPatient(id(patient));
        assertThat(
                        jdbc.queryForObject(
                                "select count(*) from dose_notification_events where occurrence_id"
                                        + " = ?",
                                Integer.class,
                                occurrence))
                .isEqualTo(1);
        jdbc.update(
                "update dose_occurrences set scheduled_at = now()-interval '2 hours' where id = ?",
                occurrence);
        lifecycle.processPatient(id(patient));
        lifecycle.processPatient(id(patient));
        assertThat(
                        jdbc.queryForObject(
                                "select count(*) from dose_notification_events where occurrence_id"
                                        + " = ?",
                                Integer.class,
                                occurrence))
                .isEqualTo(3);
        JsonNode confirmed =
                call(
                        "POST",
                        "/api/dose-occurrences/" + occurrence + "/confirm",
                        Map.of("eventId", UUID.randomUUID(), "status", "taken"),
                        patient,
                        200);
        assertThat(confirmed.get("status").asText()).isEqualTo("late");
        assertThat(
                        jdbc.queryForObject(
                                "select count(*) from dose_records where patient_id = ?",
                                Integer.class,
                                id(patient)))
                .isEqualTo(1);
    }

    @Test
    void stoppedTreatmentsAndFutureDoseClaimsAreRejected() throws Exception {
        planner.plan(id(patient), today.plusDays(1), today.plusDays(1));
        UUID occurrence =
                jdbc.queryForObject(
                        "select id from dose_occurrences where schedule_id = ?",
                        UUID.class,
                        schedule);
        call(
                "POST",
                "/api/dose-occurrences/" + occurrence + "/confirm",
                Map.of("eventId", UUID.randomUUID(), "status", "taken"),
                patient,
                409);
        jdbc.update("update medications set is_active = false where id = ?", medication);
        planner.plan(id(patient), today, today.plusDays(1));
        assertThat(
                        jdbc.queryForObject(
                                "select status from dose_occurrences where id = ?",
                                String.class,
                                occurrence))
                .isEqualTo("cancelled");
        call(
                "POST",
                "/api/dose-occurrences/" + occurrence + "/confirm",
                Map.of("eventId", UUID.randomUUID(), "status", "taken"),
                patient,
                409);
    }

    @Test
    void healthIsPublicWhileMetricsRemainAdministrative() throws Exception {
        assertThat(call("GET", "/actuator/health", null, null, 200).get("status").asText())
                .isEqualTo("UP");
        call("GET", "/actuator/metrics", null, null, 401);
        call("GET", "/actuator/metrics", null, patient, 403);
    }

    @Test
    void listIsScopedAndRangeIsBounded() throws Exception {
        String path =
                "/api/dose-occurrences?patientId="
                        + id(patient)
                        + "&from="
                        + today
                        + "&to="
                        + today.plusDays(1);
        assertThat(call("GET", path, null, patient, 200).size()).isEqualTo(2);
        call("GET", path, null, other, 403);
        call(
                "GET",
                "/api/dose-occurrences?patientId="
                        + id(patient)
                        + "&from="
                        + today
                        + "&to="
                        + today.plusDays(8),
                null,
                patient,
                400);
    }

    @Test
    void calculatedAdherenceExcludesPendingAndCancelledDoses() throws Exception {
        UUID occurrence = due(10);
        call(
                "POST",
                "/api/dose-occurrences/" + occurrence + "/confirm",
                Map.of("eventId", UUID.randomUUID(), "status", "taken"),
                patient,
                200);
        String path =
                "/api/adherence-summary?patientId="
                        + id(patient)
                        + "&from="
                        + today.minusDays(7)
                        + "&to="
                        + today.plusDays(7);
        JsonNode report = call("GET", path, null, patient, 200);
        assertThat(report.get("evaluated").asInt()).isEqualTo(1);
        assertThat(report.get("confirmedPercentage").asDouble()).isEqualTo(100);
        assertThat(report.get("pending").asInt()).isPositive();
        call("GET", path, null, other, 403);
    }

    @Test
    void adoptionDoesNotCreateMissedDosesFromLegacyHistory() {
        jdbc.update(
                "update medication_schedules set planning_starts_at = now() where id = ?",
                schedule);
        planner.plan(id(patient), today.minusDays(7), today.minusDays(1));
        assertThat(count()).isZero();
        jdbc.update(
                "update medication_schedules set frequency = 'as_needed' where id = ?", schedule);
        planner.plan(id(patient), today, today.plusDays(7));
        assertThat(count()).isZero();
    }

    @Test
    void accountErasureRemovesMedicalDataIncludingUnmappedLegacyTables() throws Exception {
        UUID occurrence = due(10);
        call(
                "POST",
                "/api/dose-occurrences/" + occurrence + "/confirm",
                Map.of("eventId", UUID.randomUUID(), "status", "taken"),
                patient,
                200);
        UUID box = UUID.randomUUID(), compartment = UUID.randomUUID(), dose = UUID.randomUUID();
        jdbc.update(
                "insert into"
                    + " smart_boxes(id,patient_id,device_serial,device_serial_number,is_paired,created_at)"
                    + " values(?,?,?,?,false,now())",
                box,
                id(patient),
                box.toString(),
                box.toString());
        jdbc.update(
                "insert into compartments(id,smart_box_id,medication_id,compartment_number)"
                        + " values(?,?,?,1)",
                compartment,
                box,
                medication);
        jdbc.update(
                "insert into"
                    + " doses(id,medication_id,created_at,updated_at,scheduled_date,status,recorded_by)"
                    + " values(?,?,now(),now(),current_date,'pending',?)",
                dose,
                medication,
                id(patient));
        jdbc.update(
                "insert into compartment_doses(id,compartment_id,dose_id,status)"
                        + " values(?,?,?,'pending')",
                UUID.randomUUID(),
                compartment,
                dose);
        deleteByMailbox(id(patient));
        assertThat(
                        jdbc.queryForObject(
                                "select count(*) from users where id=?",
                                Integer.class,
                                id(patient)))
                .isZero();
        assertThat(
                        jdbc.queryForObject(
                                "select count(*) from prescriptions where id=?",
                                Integer.class,
                                prescription))
                .isZero();
        assertThat(
                        jdbc.queryForObject(
                                "select count(*) from doses where id=?", Integer.class, dose))
                .isZero();
        assertThat(
                        jdbc.queryForObject(
                                "select count(*) from compartments where id=?",
                                Integer.class,
                                compartment))
                .isZero();
    }

    @Test
    void clinicianErasureKeepsOtherPatientsPrescriptionsWithAnInactiveAuthorReference()
            throws Exception {
        UUID doctor = users.get(2);
        deleteByMailbox(doctor);
        assertThat(
                        jdbc.queryForObject(
                                "select is_active from users where id=?", Boolean.class, doctor))
                .isFalse();
        assertThat(
                        jdbc.queryForObject(
                                "select full_name from users where id=?", String.class, doctor))
                .isEqualTo("Deleted clinician");
        assertThat(
                        jdbc.queryForObject(
                                "select count(*) from prescriptions where id=?",
                                Integer.class,
                                prescription))
                .isEqualTo(1);
        call("GET", "/prescriptions/" + prescription, null, patient, 200);
    }

    private void deleteByMailbox(UUID account) throws Exception {
        String email =
                jdbc.queryForObject("select email from users where id=?", String.class, account);
        call("POST", "/auth/request-account-deletion", Map.of("email", email), null, 202);
        String body =
                jdbc.query(
                                "select id,body_ciphertext from outbound_emails where user_id=? and"
                                        + " purpose='delete_account'",
                                (row, n) ->
                                        cipher.decrypt(
                                                row.getString(2), row.getObject(1, UUID.class)),
                                account)
                        .getFirst();
        call(
                "POST",
                "/auth/confirm-account-deletion",
                Map.of("token", body.split("#token=")[1].split("&")[0]),
                null,
                204);
    }

    @Test
    void timezoneEditsDoNotBackdateFuturePlansIntoInventedMissedDoses() throws Exception {
        OffsetDateTime future = OffsetDateTime.now(ZoneOffset.UTC).plusHours(4);
        jdbc.update(
                "update medication_schedules set scheduled_time=? where id=?",
                java.sql.Time.valueOf(future.toLocalTime()),
                schedule);
        planner.plan(id(patient), future.toLocalDate(), future.toLocalDate());
        UUID occurrence =
                jdbc.queryForObject(
                        "select id from dose_occurrences where schedule_id=?",
                        UUID.class,
                        schedule);
        UUID profile =
                jdbc.queryForObject(
                        "select id from patient_profiles where user_id=?", UUID.class, id(patient));
        call(
                "PUT",
                "/patients/" + profile,
                Map.of("userId", id(patient), "timezone", "Etc/GMT-12"),
                patient,
                200);
        planner.plan(id(patient), future.toLocalDate(), future.toLocalDate());
        lifecycle.processPatient(id(patient));
        assertThat(
                        jdbc.queryForObject(
                                "select status from dose_occurrences where id=?",
                                String.class,
                                occurrence))
                .isEqualTo("cancelled");
        assertThat(
                        jdbc.queryForObject(
                                "select count(*) from dose_records where patient_id=?",
                                Integer.class,
                                id(patient)))
                .isZero();
    }

    @Test
    void reminderPlanIsCompletePatientOwnedAndDoesNotMaterializeAnOccurrenceWindow() throws Exception {
        JsonNode plan = call("GET", "/api/reminder-plan", null, patient, 200);
        assertThat(plan.get("patientId").asText()).isEqualTo(id(patient).toString());
        assertThat(plan.get("timezone").asText()).isEqualTo("UTC");
        assertThat(plan.get("rules").size()).isEqualTo(1);
        assertThat(plan.get("rules").get(0).get("scheduleId").asText()).isEqualTo(schedule.toString());
        assertThat(plan.get("iosRepeats").size()).isEqualTo(1);
        assertThat(plan.get("iosRequiresPush").asBoolean()).isFalse();
        assertThat(count()).isZero();
        JsonNode own = call("GET", "/api/reminder-plan?patientId=" + id(patient), null, other, 200);
        assertThat(own.get("patientId").asText()).isEqualTo(id(other).toString());
        assertThat(own.get("rules").size()).isZero();
        call("GET", "/api/reminder-plan", null, null, 401);
        call("GET", "/api/reminder-plan", null, register("caregiver"), 403);
        jdbc.update("update users set email_verified=false where id=?", id(patient));
        call("GET", "/api/reminder-plan", null, patient, 403);
    }

    @Test
    void reminderPlanUsesTheEarlierMedicineDurationAndPrescriptionEnd() throws Exception {
        jdbc.update("update prescriptions set start_date=?,end_date=? where id=?", today, today.plusDays(20), prescription);
        jdbc.update("update medications set total_days=3 where id=?", medication);
        JsonNode plan = call("GET", "/api/reminder-plan", null, patient, 200);
        assertThat(plan.get("rules").get(0).get("endDate").asText()).isEqualTo(today.plusDays(2).toString());
        assertThat(plan.get("iosRepeats").size()).isZero();
        assertThat(plan.get("iosRequiresPush").asBoolean()).isFalse();
        assertThat(plan.get("iosNotifications").size()).isBetween(2, 3);
        jdbc.update("update prescriptions set end_date=? where id=?", today.plusDays(1), prescription);
        plan = call("GET", "/api/reminder-plan", null, patient, 200);
        assertThat(plan.get("rules").get(0).get("endDate").asText()).isEqualTo(today.plusDays(1).toString());
        jdbc.update("update medications set is_active=false where id=?", medication);
        assertThat(call("GET", "/api/reminder-plan", null, patient, 200).get("rules").size()).isZero();
    }

    @Test
    void reminderPlanDoesNotTurnLongOrFutureStartedIosCoursesIntoPartialOrPrematureAlarms() throws Exception {
        jdbc.update("update prescriptions set end_date=? where id=?", today.plusDays(180), prescription);
        JsonNode plan = call("GET", "/api/reminder-plan", null, patient, 200);
        assertThat(plan.get("iosRequiresPush").asBoolean()).isTrue();
        assertThat(plan.get("iosNotifications").size()).isZero();
        assertThat(plan.get("iosRepeats").size()).isZero();
        assertThat(plan.get("rules").size()).isEqualTo(1); // Android still receives the complete rule.
        jdbc.update("update prescriptions set start_date=?,end_date=null where id=?", today.plusDays(5), prescription);
        assertThat(call("GET", "/api/reminder-plan", null, patient, 200).get("iosRequiresPush").asBoolean()).isTrue();
    }

    @Test
    void reminderPlanRespectsWeekdaysPlanningCutoverAndAsNeededExclusion() throws Exception {
        jdbc.update("update prescriptions set start_date=?,end_date=? where id=?", today, today.plusDays(1), prescription);
        jdbc.update("update medication_schedules set frequency='specific_days' where id=?", schedule);
        int tomorrow = today.plusDays(1).getDayOfWeek().getValue();
        jdbc.update("insert into schedule_days(schedule_id,day_of_week) values (?,?)", schedule, tomorrow);
        OffsetDateTime cutover = OffsetDateTime.now(ZoneOffset.UTC).truncatedTo(java.time.temporal.ChronoUnit.MICROS);
        jdbc.update("update patient_profiles set timezone_changed_at=? where user_id=?", cutover, id(patient));
        JsonNode plan = call("GET", "/api/reminder-plan", null, patient, 200);
        assertThat(plan.get("rules").get(0).get("days").get(0).asInt()).isEqualTo(tomorrow);
        assertThat(Instant.parse(plan.get("rules").get(0).get("notBefore").asText())).isEqualTo(cutover.toInstant().truncatedTo(java.time.temporal.ChronoUnit.MICROS));
        assertThat(plan.get("iosNotifications").size()).isEqualTo(1);
        assertThat(plan.get("iosNotifications").get(0).get("localDate").asText()).isEqualTo(today.plusDays(1).toString());
        jdbc.update("delete from schedule_days where schedule_id=?", schedule);
        assertThat(call("GET", "/api/reminder-plan", null, patient, 200).get("rules").size()).isZero();
        jdbc.update("update medication_schedules set frequency='as_needed' where id=?", schedule);
        assertThat(call("GET", "/api/reminder-plan", null, patient, 200).get("rules").size()).isZero();
    }

    @Test
    void reminderPlanCarriesConfirmedDateDismissalsWithoutCancellingLaterRepeats() throws Exception {
        UUID occurrence = due(10);
        call("POST", "/api/dose-occurrences/" + occurrence + "/confirm", Map.of("eventId", UUID.randomUUID(), "status", "skipped"), patient, 200);
        JsonNode plan = call("GET", "/api/reminder-plan", null, patient, 200);
        assertThat(plan.get("dismissals").size()).isEqualTo(1);
        assertThat(plan.get("dismissals").get(0).get("scheduleId").asText()).isEqualTo(schedule.toString());
        assertThat(plan.get("rules").size()).isEqualTo(1);
        assertThat(plan.get("iosRepeats").size()).isEqualTo(1);
    }

    private int count() {
        return jdbc.queryForObject(
                "select count(*) from dose_occurrences where schedule_id = ?",
                Integer.class,
                schedule);
    }

    @Test
    void patientMustChooseDoctorPrescriptionBeforeAnyRemindersArePlanned() throws Exception {
        jdbc.update("update prescriptions set reminders_enabled=default where id=?", prescription);
        planner.plan(id(patient), today.minusDays(3), today.plusDays(3));
        assertThat(count()).isZero();
        assertThat(call("GET", "/api/reminder-plan", null, patient, 200).get("rules")).isEmpty();
        assertThat(call("GET", "/api/treatments/" + prescription, null, patient, 200)
                .get("remindersEnabled").asBoolean()).isFalse();
        String path = "/api/treatments/" + prescription + "/reminders";
        JsonNode selected = call("PUT", path, Map.of("enabled", true), patient, 200);
        assertThat(selected.get("enabled").asBoolean()).isTrue();
        int firstCount = count();
        assertThat(firstCount).isPositive();
        assertThat(jdbc.queryForObject("select count(*) from dose_occurrences where prescription_id=? and scheduled_at < (select reminders_enabled_at from prescriptions where id=?)", Integer.class, prescription, prescription)).isZero();
        JsonNode repeated = call("PUT", path, Map.of("enabled", true), patient, 200);
        assertThat(repeated.get("enabledAt")).isEqualTo(selected.get("enabledAt"));
        assertThat(count()).isEqualTo(firstCount);
        assertThat(call("GET", "/api/reminder-plan", null, patient, 200).get("rules")).hasSize(1);
        assertThat(jdbc.queryForObject("select count(*) from prescriptions where patient_id=?", Integer.class, id(patient))).isEqualTo(1);
    }

    @Test
    void onlyVerifiedOwnerCanChooseRemindersAndInvalidCoursesAreRejected() throws Exception {
        jdbc.update("update prescriptions set reminders_enabled=false where id=?", prescription);
        String path = "/api/treatments/" + prescription + "/reminders";
        call("PUT", path, Map.of("enabled", true), null, 401);
        call("PUT", path, Map.of("enabled", true), other, 404);
        call("PUT", path, Map.of("enabled", true), register("caregiver"), 403);
        call("PUT", path, Map.of("enabled", true), register("doctor"), 403);
        call("PUT", path, Map.of(), patient, 400);
        jdbc.update("update users set email_verified=false where id=?", id(patient));
        call("PUT", path, Map.of("enabled", true), patient, 403);
        jdbc.update("update users set email_verified=true where id=?", id(patient));
        jdbc.update("update prescriptions set end_date=? where id=?", today.minusDays(1), prescription);
        call("PUT", path, Map.of("enabled", true), patient, 409);
        jdbc.update("update prescriptions set end_date=null where id=?", prescription);
        jdbc.update("update medication_schedules set frequency='as_needed' where id=?", schedule);
        call("PUT", path, Map.of("enabled", true), patient, 409);
        jdbc.update("update medication_schedules set frequency='daily' where id=?", schedule);
        jdbc.update("update medications set is_active=false where id=?", medication);
        call("PUT", path, Map.of("enabled", true), patient, 409);
    }

    @Test
    void stoppingPrescriptionRemindersCancelsPendingWorkAndKeepsClinicalHistory() throws Exception {
        UUID past = due(10);
        lifecycle.processPatient(id(patient));
        planner.plan(id(patient), today.plusDays(1), today.plusDays(3));
        String path = "/api/treatments/" + prescription + "/reminders";
        call("PUT", path, Map.of("enabled", false), patient, 200);
        call("PUT", path, Map.of("enabled", false), patient, 200);
        assertThat(jdbc.queryForObject("select status from dose_occurrences where id=?", String.class, past)).isEqualTo("cancelled");
        assertThat(jdbc.queryForObject("select count(*) from dose_occurrences where prescription_id=? and status='pending'", Integer.class, prescription)).isZero();
        lifecycle.processPatient(id(patient));
        assertThat(jdbc.queryForObject("select count(*) from dose_records where patient_id=?", Integer.class, id(patient))).isZero();
        assertThat(call("GET", "/api/reminder-plan", null, patient, 200).get("rules")).isEmpty();
        call("GET", "/api/treatments/" + prescription, null, patient, 200);
        call("PUT", path, Map.of("enabled", true), patient, 200);
        assertThat(jdbc.queryForObject("select status from dose_occurrences where id=?", String.class, past)).isEqualTo("cancelled");
        assertThat(jdbc.queryForObject("select count(*) from medications where prescription_id=?", Integer.class, prescription)).isEqualTo(1);
    }

    @Test
    void alarmCanConfirmAnUncachedOccurrenceAndReplayTheOriginalEvent() throws Exception {
        Map<String, Object> command = alarmCommand();
        assertThat(count()).isZero();
        JsonNode saved = call("POST", "/api/dose-occurrences/confirm-alarm", command, patient, 200);
        assertThat(saved.get("status").asText()).isEqualTo("taken");
        assertThat(saved.get("scheduleId").asText()).isEqualTo(schedule.toString());
        assertThat(call("POST", "/api/dose-occurrences/confirm-alarm", command, patient, 200)).isEqualTo(saved);
        assertThat(jdbc.queryForObject("select count(*) from dose_records where patient_id=?", Integer.class, id(patient))).isEqualTo(1);
        Map<String, Object> changed = new HashMap<>(command);
        changed.put("takenAt", OffsetDateTime.parse(command.get("takenAt").toString()).plusMinutes(1));
        call("POST", "/api/dose-occurrences/confirm-alarm", changed, patient, 409);
        changed.put("eventId", UUID.randomUUID());
        call("POST", "/api/dose-occurrences/confirm-alarm", changed, patient, 409);
    }

    @Test
    void alarmConfirmationRequiresTheVerifiedPatientOwner() throws Exception {
        Map<String, Object> command = alarmCommand();
        call("POST", "/api/dose-occurrences/confirm-alarm", command, null, 401);
        call("POST", "/api/dose-occurrences/confirm-alarm", command, other, 403);
        call("POST", "/api/dose-occurrences/confirm-alarm", command, register("caregiver"), 403);
        jdbc.update("update users set email_verified=false where id=?", id(patient));
        call("POST", "/api/dose-occurrences/confirm-alarm", command, patient, 403);
        assertThat(count()).isZero();
    }

    @Test
    void alarmConfirmationRejectsChangedTimesDisabledPlansAndExpiredOfflineRecords() throws Exception {
        Map<String, Object> command = alarmCommand();
        jdbc.update("update medication_schedules set scheduled_time='11:00' where id=?", schedule);
        call("POST", "/api/dose-occurrences/confirm-alarm", command, patient, 409);
        jdbc.update("update medication_schedules set scheduled_time='10:00' where id=?", schedule);
        jdbc.update("update prescriptions set reminders_enabled=false where id=?", prescription);
        // No canonical occurrence exists because the previous conflicting transaction rolled back.
        call("POST", "/api/dose-occurrences/confirm-alarm", command, patient, 409);
        Map<String, Object> old = new HashMap<>(command);
        old.put("localDate", today.minusDays(9));
        call("POST", "/api/dose-occurrences/confirm-alarm", old, patient, 409);
        old.put("localDate", today.plusDays(2));
        call("POST", "/api/dose-occurrences/confirm-alarm", old, patient, 409);
        assertThat(count()).isZero();
    }

    @Test
    void alarmConfirmationValidatesTheIntakeTimeAndRequiredFields() throws Exception {
        Map<String, Object> command = new HashMap<>(alarmCommand());
        command.put("takenAt", OffsetDateTime.now(ZoneOffset.UTC).plusHours(1));
        call("POST", "/api/dose-occurrences/confirm-alarm", command, patient, 400);
        command.remove("takenAt");
        call("POST", "/api/dose-occurrences/confirm-alarm", command, patient, 400);
        JsonNode rule = call("GET", "/api/reminder-plan", null, patient, 200).get("rules").get(0);
        assertThat(rule.get("drugName").asText()).isEqualTo("Test Drug");
        assertThat(rule.get("dosage").asText()).isEqualTo("5 mg");
    }

    private Map<String, Object> alarmCommand() {
        OffsetDateTime at = today.minusDays(1).atTime(10, 0).atOffset(ZoneOffset.UTC);
        return Map.of("scheduleId", schedule, "localDate", at.toLocalDate(), "scheduledAt", at,
                "eventId", UUID.randomUUID(), "takenAt", at.plusMinutes(5));
    }

    private UUID due(int minutes) {
        UUID occurrence = UUID.randomUUID();
        OffsetDateTime time = OffsetDateTime.now(ZoneOffset.UTC).minusMinutes(minutes);
        jdbc.update(
                "insert into"
                    + " dose_occurrences(id,patient_id,prescription_id,medication_id,schedule_id,local_date,scheduled_at,timezone,drug_name,dosage)"
                    + " values (?,?,?,?,?,?,?,'UTC','Test Drug','5 mg')",
                occurrence,
                id(patient),
                prescription,
                medication,
                schedule,
                time.toLocalDate(),
                time);
        return occurrence;
    }

    private UUID id(JsonNode node) {
        return UUID.fromString(node.get("userId").asText());
    }

    private JsonNode register(String role) throws Exception {
        JsonNode auth =
                call(
                        "POST",
                        "/auth/register",
                        Map.of(
                                "fullName",
                                "Dose Test",
                                "email",
                                UUID.randomUUID() + "@example.com",
                                "password",
                                "TestPassword123",
                                "role",
                                role,
                                "preferredLanguage",
                                "en"),
                        null,
                        201);
        users.add(id(auth));
        jdbc.update("update users set email_verified = true where id = ?", id(auth));
        return auth;
    }

    private HttpResponse<String> raw(String method, String path, Object body, JsonNode auth)
            throws Exception {
        var request =
                HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + path))
                        .header("Content-Type", "application/json");
        if (auth != null)
            request.header("Authorization", "Bearer " + auth.get("accessToken").asText());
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

    private JsonNode call(String method, String path, Object body, JsonNode auth, int expected)
            throws Exception {
        var response = raw(method, path, body, auth);
        assertThat(response.statusCode()).as(path + ": " + response.body()).isEqualTo(expected);
        return response.body().isBlank() ? json.nullNode() : json.readTree(response.body());
    }
}
