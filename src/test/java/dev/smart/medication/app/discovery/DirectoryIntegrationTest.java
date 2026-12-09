package dev.smart.medication.app.discovery;

import static org.assertj.core.api.Assertions.assertThat;

import dev.smart.medication.app.support.IsolatedPostgresDatabase;

import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.net.URI;
import java.net.http.*;
import java.util.*;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@IsolatedPostgresDatabase
class DirectoryIntegrationTest {
    @LocalServerPort int port;
    @Autowired JdbcTemplate jdbc;
    @Autowired JsonMapper json;
    @Autowired PasswordEncoder passwords;
    HttpClient client = HttpClient.newHttpClient();
    List<UUID> users = new ArrayList<>();
    List<UUID> entries = new ArrayList<>();
    UUID batch;
    JsonNode doctor, other, patient, pending;

    @BeforeEach
    void setup() throws Exception {
        batch = UUID.randomUUID();
        jdbc.update(
                "insert into"
                    + " directory_imports(id,source,dataset_url,dataset_sha256,license,record_count)"
                    + " values(?,'osm','https://example.org',?,'ODbL-1.0',1)",
                batch,
                "a".repeat(64));
        doctor = account("doctor");
        other = account("doctor");
        patient = account("patient");
        pending = account("doctor_pending");
    }

    @AfterEach
    void cleanup() {
        for (UUID id : entries) {
            jdbc.update("delete from directory_locations where provider_id=?", id);
            jdbc.update("delete from directory_providers where id=?", id);
        }
        jdbc.update("delete from directory_imports where id=?", batch);
        for (UUID id : users) jdbc.update("delete from users where id=?", id);
    }

    @Test
    void listingIsOptInAndBranchesHaveIndependentPublication() throws Exception {
        UUID a = UUID.randomUUID(), b = UUID.randomUUID();
        call(
                "PUT",
                "/api/my-practice/clinics/" + a,
                clinic("Cairo", 30.0, 31.0, true, 0),
                doctor,
                200);
        call(
                "PUT",
                "/api/my-practice/clinics/" + b,
                clinic("Giza", 29.0, 30.0, false, 0),
                doctor,
                200);
        assertThat(search().get("items").isEmpty()).isTrue();
        call("PUT", "/api/my-practice/visibility", Map.of("visible", true), doctor, 200);
        var page = search();
        assertThat(page.get("items").size()).isEqualTo(1);
        assertThat(page.get("items").get(0).get("clinicCount").asInt()).isEqualTo(1);
        var detail = call("GET", "/api/doctor-directory/" + id(doctor), null, patient, 200);
        assertThat(detail.get("clinics").size()).isEqualTo(1);
        assertThat(detail.toString()).doesNotContain("license", "email", "password", "patient");
        call(
                "PUT",
                "/api/my-practice/clinics/" + b,
                clinic("Giza", 29.0, 30.0, true, 1),
                doctor,
                200);
        assertThat(search().get("items").size()).isEqualTo(1);
        assertThat(search().get("items").get(0).get("clinicCount").asInt()).isEqualTo(2);
        call("PUT", "/api/my-practice/visibility", Map.of("visible", false), doctor, 200);
        call("GET", "/api/doctor-directory/" + id(doctor), null, patient, 404);
    }

    @Test
    void directoryIncludesUnrelatedDoctorsAndNeverGrantsClinicalAccess() throws Exception {
        for (JsonNode d : List.of(doctor, other)) {
            call("PUT", "/api/my-practice/visibility", Map.of("visible", true), d, 200);
            call(
                    "PUT",
                    "/api/my-practice/clinics/" + UUID.randomUUID(),
                    clinic("Cairo", 30, 31, true, 0),
                    d,
                    200);
        }
        // Only one is linked; both must be found by this patient.
        jdbc.update(
                "insert into doctor_patient_relations(id,doctor_user_id,patient_user_id,status)"
                        + " values(gen_random_uuid(),?,?,'accepted')",
                id(doctor),
                id(patient));
        assertThat(search().get("items").size()).isEqualTo(2);
        call("GET", "/api/doctor-directory/" + id(other), null, patient, 200);
        call("GET", "/api/treatments?patientId=" + id(patient), null, other, 403);
    }

    @Test
    void arabicClinicWithSeveralVisitingDaysCanBeSavedAndReadBack() throws Exception {
        var value = clinic("مدينة نصر", 30.055, 31.34, false, 0);
        value.put("name", "عيادة دكتور أحمد");
        value.put("address", "شارع الطيران، الدور الثاني");
        value.put("phone", "01000000001");
        value.put(
                "hours",
                List.of(
                        Map.of("day", 6, "from", "17:30", "to", "21:30"),
                        Map.of("day", 7, "from", "20:00", "to", "02:00")));
        String path = "/api/my-practice/clinics/" + UUID.randomUUID();
        var saved = call("PUT", path, value, doctor, 200);
        assertThat(saved.get("name").asText()).isEqualTo("عيادة دكتور أحمد");
        assertThat(saved.get("hours").size()).isEqualTo(2);
        assertThat(saved.get("timezone").asText()).isEqualTo("Africa/Cairo");
        value.put("revision", saved.get("revision").asInt());
        value.put("hours", json.convertValue(saved.get("hours"), List.class));
        call("PUT", path, value, doctor, 200);
    }

    @Test
    void filteringAndNearestBranchPrecedeDoctorPagination() throws Exception {
        for (JsonNode d : List.of(doctor, other)) {
            call("PUT", "/api/my-practice/visibility", Map.of("visible", true), d, 200);
            call(
                    "PUT",
                    "/api/my-practice/clinics/" + UUID.randomUUID(),
                    clinic("Cairo", 31.0, 32.0, true, 0),
                    d,
                    200);
        }
        UUID near = UUID.randomUUID();
        call(
                "PUT",
                "/api/my-practice/clinics/" + near,
                clinic("Giza 100%", 30.0, 31.0, true, 0),
                doctor,
                200);
        var closest =
                call(
                        "GET",
                        "/api/doctor-directory?latitude=30&longitude=31&limit=1",
                        null,
                        patient,
                        200);
        assertThat(closest.get("hasMore").asBoolean()).isTrue();
        assertThat(closest.get("items").get(0).get("clinic").get("id").asText())
                .isEqualTo(near.toString());
        assertThat(closest.get("items").get(0).get("distanceKm").asDouble()).isZero();
        var filtered = call("GET", "/api/doctor-directory?area=%25&limit=1", null, patient, 200);
        assertThat(filtered.get("items").size()).isEqualTo(1);
        assertThat(filtered.get("items").get(0).get("clinic").get("id").asText())
                .isEqualTo(near.toString());
        assertThat(
                        call("GET", "/api/doctor-directory?area=missing", null, patient, 200)
                                .get("items")
                                .isEmpty())
                .isTrue();
        call("GET", "/api/doctor-directory?latitude=30", null, patient, 400);
        call("GET", "/api/doctor-directory?latitude=NaN&longitude=30", null, patient, 400);
        call("GET", "/api/doctor-directory?limit=101", null, patient, 400);
    }

    @Test
    void branchOwnershipAndRevisionProtectEditsAndDeletion() throws Exception {
        UUID branch = UUID.randomUUID();
        String path = "/api/my-practice/clinics/" + branch;
        call("PUT", path, clinic("Cairo", 30, 31, true, 0), doctor, 200);
        call("PUT", path, clinic("stolen", 30, 31, true, 1), other, 404);
        call("DELETE", path + "?revision=1", null, other, 404);
        call("PUT", path, clinic("stale", 30, 31, true, 0), doctor, 409);
        call("PUT", path, clinic("Updated", 30, 31, false, 1), doctor, 200);
        call("DELETE", path + "?revision=1", null, doctor, 409);
        assertThat(
                        call("GET", "/api/my-practice", null, doctor, 200)
                                .get("clinics")
                                .get(0)
                                .get("area")
                                .asText())
                .isEqualTo("Updated");
        call("DELETE", path + "?revision=2", null, doctor, 200);
        assertThat(call("GET", "/api/my-practice", null, doctor, 200).get("clinics").isEmpty())
                .isTrue();
        call("GET", "/api/my-practice", null, patient, 403);
        call("PUT", path, clinic("Cairo", 30, 31, true, 0), pending, 403);
        call("GET", "/api/doctor-directory", null, null, 401);
    }

    @Test
    void suspendedOrUnapprovedDoctorDisappearsWithoutChangingClinic() throws Exception {
        call(
                "PUT",
                "/api/my-practice/clinics/" + UUID.randomUUID(),
                clinic("Cairo", 30, 31, true, 0),
                doctor,
                200);
        call("PUT", "/api/my-practice/visibility", Map.of("visible", true), doctor, 200);
        jdbc.update("update users set is_active=false where id=?", id(doctor));
        assertThat(search().get("items").isEmpty()).isTrue();
        call("GET", "/api/doctor-directory/" + id(doctor), null, patient, 404);
        jdbc.update("update users set is_active=true,role='doctor_pending' where id=?", id(doctor));
        assertThat(search().get("items").isEmpty()).isTrue();
    }

    @Test
    void hoursAndCoordinatesAreValidatedBeforeSaving() throws Exception {
        String path = "/api/my-practice/clinics/" + UUID.randomUUID();
        var value = clinic("Cairo", 30, 31, false, 0);
        value.put("hours", List.of(Map.of("day", 1, "from", "08:00", "to", "08:00")));
        call("PUT", path, value, doctor, 400);
        value.put("hours", List.of(Map.of("day", 1, "from", "20:00", "to", "02:00")));
        value.put("latitude", 91);
        call("PUT", path, value, doctor, 400);
        value.put("latitude", 30);
        value.put("timezone", "Invalid/Timezone");
        call("PUT", path, value, doctor, 400);
        value.put("timezone", "Africa/Cairo");
        call("PUT", path, value, doctor, 200);
        value.put("revision", 1);
        value.put(
                "hours",
                List.of(
                        Map.of("day", 1, "from", "08:00", "to", "09:00"),
                        Map.of("day", 1, "from", "10:00", "to", "11:00")));
        call("PUT", path, value, doctor, 400);
        assertThat(jdbc.queryForObject("select count(*) from doctor_clinic_hours", Integer.class))
                .isEqualTo(1);
    }

    @Test
    void concurrentClaimsOfOneClinicIdCannotOverwriteAnotherPractice() throws Exception {
        UUID branch = UUID.randomUUID();
        try (var executor = java.util.concurrent.Executors.newVirtualThreadPerTaskExecutor()) {
            var start = new java.util.concurrent.CountDownLatch(1);
            var first =
                    executor.submit(
                            () -> {
                                start.await();
                                return uncheckedSave(branch, doctor);
                            });
            var second =
                    executor.submit(
                            () -> {
                                start.await();
                                return uncheckedSave(branch, other);
                            });
            start.countDown();
            assertThat(List.of(first.get(), second.get())).containsExactlyInAnyOrder(200, 404);
        }
        assertThat(
                        jdbc.queryForObject(
                                "select count(*) from doctor_clinics where id=?",
                                Integer.class,
                                branch))
                .isEqualTo(1);
        assertThat(
                        jdbc.queryForObject(
                                "select count(*) from doctor_clinic_hours where clinic_id=?",
                                Integer.class,
                                branch))
                .isEqualTo(1);
    }

    private int uncheckedSave(UUID branch, JsonNode session) throws Exception {
        var request =
                HttpRequest.newBuilder(
                                URI.create(
                                        "http://127.0.0.1:"
                                                + port
                                                + "/api/my-practice/clinics/"
                                                + branch))
                        .header("Content-Type", "application/json")
                        .header("Authorization", "Bearer " + session.get("accessToken").asText())
                        .PUT(
                                HttpRequest.BodyPublishers.ofString(
                                        json.writeValueAsString(clinic("Cairo", 30, 31, true, 0))))
                        .build();
        return client.send(request, HttpResponse.BodyHandlers.ofString()).statusCode();
    }

    @Test
    void clinicCapacityIsBoundedAndDoesNotPreventEditingExistingBranches() throws Exception {
        UUID first = UUID.randomUUID();
        call(
                "PUT",
                "/api/my-practice/clinics/" + first,
                clinic("Cairo", 30, 31, false, 0),
                doctor,
                200);
        for (int i = 1; i < 20; i++)
            call(
                    "PUT",
                    "/api/my-practice/clinics/" + UUID.randomUUID(),
                    clinic("Cairo", 30, 31, false, 0),
                    doctor,
                    200);
        call(
                "PUT",
                "/api/my-practice/clinics/" + UUID.randomUUID(),
                clinic("Cairo", 30, 31, false, 0),
                doctor,
                409);
        call(
                "PUT",
                "/api/my-practice/clinics/" + first,
                clinic("Updated", 30, 31, true, 1),
                doctor,
                200);
    }

    @Test
    void publicIntroductionIsDoctorOwnedAndCannotChangeReviewedCredentials() throws Exception {
        var own = call("GET", "/api/my-practice", null, doctor, 200);
        assertThat(own.get("specialty").asText()).isEqualTo("Internal medicine");
        assertThat(own.get("name").asText()).startsWith("Doctor ");
        call("PUT", "/api/my-practice/profile", Map.of("bio", "Updated introduction"), doctor, 200);
        assertThat(call("GET", "/api/my-practice", null, doctor, 200).get("bio").asText())
                .isEqualTo("Updated introduction");
        call("PUT", "/api/my-practice/profile", Map.of("bio", "x".repeat(2001)), doctor, 400);
        call("PUT", "/api/my-practice/profile", Map.of("bio", "stolen"), patient, 403);
        assertThat(
                        jdbc.queryForObject(
                                "select specialty from doctor_profiles where user_id=?",
                                String.class,
                                id(doctor)))
                .isEqualTo("Internal medicine");
    }

    @Test
    void legacyProfileEndpointsCannotBypassDirectoryVisibilityOrExposeCredentials()
            throws Exception {
        UUID profile =
                jdbc.queryForObject(
                        "select id from doctor_profiles where user_id=?", UUID.class, id(doctor));
        String ownId = profile.toString();
        assertThat(call("GET", "/doctors", null, patient, 200).toString()).doesNotContain(ownId);
        call("GET", "/doctors/" + profile, null, patient, 403);
        assertThat(
                        call("GET", "/doctors/" + profile, null, doctor, 200)
                                .get("licenseNumber")
                                .asText())
                .isEqualTo(id(doctor).toString());
        call("PUT", "/api/my-practice/visibility", Map.of("visible", true), doctor, 200);
        assertThat(call("GET", "/doctors", null, patient, 200).toString()).contains(ownId);
        assertThat(
                        call("GET", "/doctors/" + profile, null, patient, 200)
                                .get("licenseNumber")
                                .isNull())
                .isTrue();
        call("PUT", "/api/my-practice/visibility", Map.of("visible", false), doctor, 200);
        UUID relation = UUID.randomUUID();
        jdbc.update(
                "insert into doctor_patient_relations(id,doctor_user_id,patient_user_id,status)"
                        + " values(?,?,?,'accepted')",
                relation,
                id(doctor),
                id(patient));
        assertThat(
                        call("GET", "/doctors/" + profile, null, patient, 200)
                                .get("licenseNumber")
                                .isNull())
                .isTrue();
        jdbc.update("update doctor_patient_relations set status='revoked' where id=?", relation);
        call("GET", "/doctors/" + profile, null, patient, 403);
        assertThat(call("GET", "/doctors", null, patient, 200).toString()).doesNotContain(ownId);
    }

    @Test
    void egyptCatalogUsesStableValuesAndGovernorateFilterPrecedesPaging() throws Exception {
        var catalog = call("GET", "/api/reference-data/egypt-care", null, pending, 200);
        assertThat(catalog.get("timezone").asText()).isEqualTo("Africa/Cairo");
        assertThat(catalog.get("governorates").size()).isEqualTo(27);
        assertThat(catalog.get("specialties").size()).isGreaterThan(20);
        for (JsonNode d : List.of(doctor, other)) {
            call("PUT", "/api/my-practice/visibility", Map.of("visible", true), d, 200);
            call(
                    "PUT",
                    "/api/my-practice/clinics/" + UUID.randomUUID(),
                    clinic("Cairo", 30, 31, true, 0),
                    d,
                    200);
        }
        UUID giza = UUID.randomUUID();
        call(
                "PUT",
                "/api/my-practice/clinics/" + giza,
                clinic("Giza", 30, 31, true, 0),
                doctor,
                200);
        var page =
                call("GET", "/api/doctor-directory?governorate=giza&limit=1", null, patient, 200);
        assertThat(page.get("hasMore").asBoolean()).isFalse();
        assertThat(page.get("items").size()).isEqualTo(1);
        assertThat(page.get("items").get(0).get("clinic").get("id").asText())
                .isEqualTo(giza.toString());
        assertThat(page.get("items").get(0).get("clinics").size()).isEqualTo(1);
        // The Arabic alias matches existing English clinical credentials.
        String alias = java.net.URLEncoder.encode("باطنه", java.nio.charset.StandardCharsets.UTF_8);
        assertThat(
                        call("GET", "/api/doctor-directory?specialty=" + alias, null, patient, 200)
                                .get("items")
                                .size())
                .isEqualTo(2);
        call("GET", "/api/doctor-directory?specialty=invented", null, patient, 400);
        call("GET", "/api/doctor-directory?governorate=invented", null, patient, 400);
    }

    @Test
    void clinicWritesRequireListedGovernorateAndCairoTimezone() throws Exception {
        var value = clinic("Cairo", 30, 31, true, 0);
        value.put("governorate", "Cairo");
        call("PUT", "/api/my-practice/clinics/" + UUID.randomUUID(), value, doctor, 400);
        value.put("governorate", "cairo");
        value.put("timezone", "Asia/Amman");
        call("PUT", "/api/my-practice/clinics/" + UUID.randomUUID(), value, doctor, 400);
        value.put("timezone", "Africa/Cairo");
        UUID clinic = UUID.randomUUID();
        call("PUT", "/api/my-practice/clinics/" + clinic, value, doctor, 200);
        // Unknown legacy governorates are preserved, not inferred from coordinates or district
        // names.
        jdbc.update("update doctor_clinics set governorate=null where id=?", clinic);
        call("PUT", "/api/my-practice/visibility", Map.of("visible", true), doctor, 200);
        assertThat(search().get("items").size()).isEqualTo(1);
        assertThat(
                        call("GET", "/api/doctor-directory?governorate=cairo", null, patient, 200)
                                .get("items")
                                .size())
                .isZero();
    }

    @Test
    void externalDirectoryIsVersionedRankedAndNeverCreatesAnAccount() throws Exception {
        UUID external = external("Independent practice", "internal-medicine", 30.0, 31.0);
        call("PUT", "/api/my-practice/visibility", Map.of("visible", true), doctor, 200);
        call(
                "PUT",
                "/api/my-practice/clinics/" + UUID.randomUUID(),
                clinic("Cairo", 31, 32, true, 0),
                doctor,
                200);
        // Existing APKs contain an approval claim and must not receive external listings.
        assertThat(search().get("items").size()).isEqualTo(1);
        call("GET", "/api/doctor-directory/" + external, null, patient, 404);
        var page =
                call(
                        "GET",
                        "/api/doctor-directory?catalogVersion=2&latitude=30&longitude=31&limit=1",
                        null,
                        patient,
                        200);
        assertThat(page.get("hasMore").asBoolean()).isTrue();
        assertThat(page.at("/items/0/id").asText()).isEqualTo(external.toString());
        assertThat(page.at("/items/0/distanceKm").asDouble()).isZero();
        var detail =
                call(
                        "GET",
                        "/api/doctor-directory/" + external + "?catalogVersion=2",
                        null,
                        patient,
                        200);
        assertThat(detail.at("/clinics/0/phone").asText()).isEmpty();
        assertThat(detail.at("/clinics/0/hours").isEmpty()).isTrue();
        assertThat(detail.toString()).doesNotContain("source_id", "license", "email");
        assertThat(
                        jdbc.queryForObject(
                                "select count(*) from users where id=?", Integer.class, external))
                .isZero();
        call("GET", "/api/my-practice", null, patient, 403);
        call(
                "PUT",
                "/api/my-practice/clinics/" + external,
                clinic("Cairo", 30, 31, true, 0),
                doctor,
                404);
        // UUID collision is not a path to changing reference data ownership.
        assertThat(
                        jdbc.queryForObject(
                                "select name from directory_providers where id=?",
                                String.class,
                                external))
                .isEqualTo("Independent practice");
    }

    @Test
    void suppressedOrLinkedEntriesNeverBypassPlatformVisibility() throws Exception {
        UUID external = external("Independent practice", "internal-medicine", 30, 31);
        assertThat(
                        call("GET", "/api/doctor-directory?catalogVersion=2", null, patient, 200)
                                .get("items")
                                .size())
                .isEqualTo(1);
        jdbc.update("update directory_providers set suppressed=true where id=?", external);
        call("GET", "/api/doctor-directory/" + external + "?catalogVersion=2", null, patient, 404);
        jdbc.update(
                "update directory_providers set"
                    + " suppressed=false,linked_doctor_user_id=?,claimed_at=now() where id=?",
                id(doctor),
                external);
        assertThat(
                        call("GET", "/api/doctor-directory?catalogVersion=2", null, patient, 200)
                                .get("items")
                                .isEmpty())
                .isTrue();
    }

    @Test
    void erasingLinkedAccountDoesNotBlockDeletionOrRepublishAnExternalIdentity() throws Exception {
        UUID external = external("Claimed practice", "internal-medicine", 30, 31);
        jdbc.update(
                "update directory_providers set linked_doctor_user_id=?,claimed_at=now() where"
                        + " id=?",
                id(doctor),
                external);
        jdbc.update("delete from users where id=?", id(doctor));
        assertThat(
                        jdbc.queryForObject(
                                "select linked_doctor_user_id is null and claimed_at is not null"
                                        + " from directory_providers where id=?",
                                Boolean.class,
                                external))
                .isTrue();
        assertThat(
                        call("GET", "/api/doctor-directory?catalogVersion=2", null, patient, 200)
                                .get("items")
                                .isEmpty())
                .isTrue();
        assertThat(
                        call("GET", "/api/doctor-directory/open-data", null, null, 200)
                                .get("items")
                                .isEmpty())
                .isTrue();
    }

    @Test
    void publicExportHasLicenseAndOnlyPublicSourceData() throws Exception {
        UUID external = external("Independent practice", "", 30, 31);
        external("Second practice", "dentistry", 30, 31);
        var page = call("GET", "/api/doctor-directory/open-data?limit=1", null, null, 200);
        assertThat(page.get("license").asText()).isEqualTo("ODbL-1.0");
        assertThat(page.get("items").size()).isEqualTo(1);
        assertThat(page.get("next").isNull()).isFalse();
        var next =
                call(
                        "GET",
                        "/api/doctor-directory/open-data?limit=1&after="
                                + page.get("next").asText(),
                        null,
                        null,
                        200);
        assertThat(next.get("items").size()).isEqualTo(1);
        assertThat(next.get("next").isNull()).isTrue();
        assertThat(page.toString()).doesNotContain("password", "email", "patient", "linked_doctor");
        jdbc.update("update directory_providers set suppressed=true where id=?", external);
        assertThat(
                        call("GET", "/api/doctor-directory/open-data", null, null, 200)
                                .get("items")
                                .size())
                .isEqualTo(1);
        call("GET", "/api/doctor-directory/open-data?limit=1001", null, null, 400);
    }

    UUID external(String name, String specialty, double lat, double lon) {
        UUID id = UUID.randomUUID();
        entries.add(id);
        jdbc.update(
                "insert into directory_providers(id,name,specialty,published) values(?,?,?,true)",
                id,
                name,
                specialty);
        jdbc.update(
                "insert into"
                    + " directory_locations(id,provider_id,source,source_id,source_url,import_id,name,latitude,longitude,governorate)"
                    + " values(?,?,"
                    + " 'osm',?,'https://www.openstreetmap.org/node/1',?,?,?,?,'cairo')",
                id,
                id,
                id.toString(),
                batch,
                name,
                lat,
                lon);
        return id;
    }

    Map<String, Object> clinic(
            String area, double lat, double lon, boolean published, int revision) {
        var value = new HashMap<String, Object>();
        value.put("name", "Main clinic");
        value.put("area", area);
        value.put("governorate", area.startsWith("Giza") ? "giza" : "cairo");
        value.put("address", "Street 5");
        value.put("phone", "+201000000000");
        value.put("latitude", lat);
        value.put("longitude", lon);
        value.put("timezone", "Africa/Cairo");
        value.put("published", published);
        value.put("revision", revision);
        value.put("hours", List.of(Map.of("day", 1, "from", "17:00", "to", "21:00")));
        return value;
    }

    JsonNode search() throws Exception {
        return call("GET", "/api/doctor-directory", null, patient, 200);
    }

    UUID id(JsonNode session) {
        return UUID.fromString(session.get("userId").asText());
    }

    JsonNode account(String role) throws Exception {
        UUID id = UUID.randomUUID();
        users.add(id);
        String email = id + "@example.com";
        jdbc.update(
                "insert into users(id,full_name,email,password_hash,role,email_verified)"
                        + " values(?,?,?,?,?,true)",
                id,
                "Doctor " + users.size(),
                email,
                passwords.encode("TestPassword123!"),
                role);
        if (role.equals("doctor"))
            jdbc.update(
                    "insert into doctor_profiles(user_id,specialty,license_number)"
                            + " values(?,'Internal medicine',?)",
                    id,
                    id.toString());
        return call(
                "POST",
                "/auth/login",
                Map.of("email", email, "password", "TestPassword123!"),
                null,
                200);
    }

    JsonNode call(String method, String path, Object body, JsonNode session, int status)
            throws Exception {
        var builder =
                HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + path))
                        .header("Content-Type", "application/json");
        if (session != null)
            builder.header("Authorization", "Bearer " + session.get("accessToken").asText());
        builder.method(
                method,
                body == null
                        ? HttpRequest.BodyPublishers.noBody()
                        : HttpRequest.BodyPublishers.ofString(json.writeValueAsString(body)));
        var result = client.send(builder.build(), HttpResponse.BodyHandlers.ofString());
        assertThat(result.statusCode())
                .as(method + " " + path + ": " + result.body())
                .isEqualTo(status);
        return result.body().isBlank() ? json.createObjectNode() : json.readTree(result.body());
    }
}
