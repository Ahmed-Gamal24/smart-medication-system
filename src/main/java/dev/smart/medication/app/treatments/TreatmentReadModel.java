package dev.smart.medication.app.treatments;

import dev.smart.medication.app.auth.security.AccessPolicy;
import dev.smart.medication.app.common.ListWindow;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.time.*;
import java.util.*;
import java.util.stream.Collectors;

/** Complete medication/schedule children for each bounded prescription page. */
@Service
public class TreatmentReadModel {
    public record Slot(UUID id, String time, String frequency, List<Integer> days) {}

    public record Drug(
            UUID id,
            String drugName,
            String dosage,
            String instructions,
            boolean active,
            boolean assignable,
            Integer totalDays,
            List<Slot> schedules) {}

    public record Treatment(
            UUID id,
            UUID patientId,
            String patientName,
            UUID doctorId,
            String doctorName,
            String doctorSpecialty,
            String diagnosis,
            String notes,
            LocalDate startDate,
            LocalDate endDate,
            String status,
            String source,
            String reportedPrescriber,
            UUID replacesId,
            boolean remindersEnabled,
            List<Drug> medications) {}

    private final NamedParameterJdbcTemplate jdbc;
    private final AccessPolicy access;
    private final Clock clock;

    public TreatmentReadModel(NamedParameterJdbcTemplate jdbc, AccessPolicy access, Clock clock) {
        this.jdbc = jdbc;
        this.access = access;
        this.clock = clock;
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public List<Treatment> list(UUID patient, String status) {
        return read(patient, status, null);
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public Treatment one(UUID id) {
        var rows = jdbc.queryForList("select patient_id from prescriptions where id=:id", Map.of("id", id));
        if (rows.isEmpty()) throw AccessPolicy.notFound();
        return read((UUID) rows.getFirst().get("patient_id"), null, id).getFirst();
    }

    private List<Treatment> read(UUID patient, String status, UUID selectedId) {
        var patients = access.readablePatientIds();
        if (patient != null) {
            access.requirePatientRead(patient);
            patients = List.of(patient);
        }
        if (patients.isEmpty()) return List.of();
        if (status != null && !Set.of("active", "completed", "cancelled").contains(status))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid treatment status");
        var page = ListWindow.request();
        Map<String, Object> args = new HashMap<>();
        args.put("patients", patients);
        args.put("limit", page.getPageSize());
        args.put("offset", page.getOffset());
        String where = "";
        if (status != null) {
            where = " and p.status=:status";
            args.put("status", status);
        }
        if (selectedId != null) { where += " and p.id=:id"; args.put("id", selectedId); args.put("offset", 0); }
        var parents =
                jdbc.queryForList(
                        "select p.*,u.full_name patient_name,d.full_name doctor_name,dp.specialty doctor_specialty from"
                            + " prescriptions p join users u on u.id=p.patient_id left join users d on"
                            + " d.id=p.doctor_id left join doctor_profiles dp on dp.user_id=p.doctor_id"
                            + " where p.patient_id in(:patients)"
                                + where
                                + " order by p.created_at desc,p.id limit :limit offset :offset",
                        args);
        if (parents.isEmpty()) return List.of();
        var ids = parents.stream().map(row -> (UUID) row.get("id")).toList();
        var drugs =
                jdbc.queryForList(
                        "select * from medications where prescription_id in(:ids) order by"
                            + " created_at,id limit 2001",
                        Map.of("ids", ids));
        if (drugs.size() > 2000)
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT, "Choose a smaller treatment page");
        List<Map<String, Object>> schedules =
                drugs.isEmpty()
                        ? List.of()
                        : jdbc.queryForList(
                                "select * from medication_schedules where medication_id in(:ids)"
                                    + " and is_active order by scheduled_time,id",
                                Map.of(
                                        "ids",
                                        drugs.stream().map(row -> (UUID) row.get("id")).toList()));
        List<Map<String, Object>> days =
                schedules.isEmpty()
                        ? List.of()
                        : jdbc.queryForList(
                                "select * from schedule_days where schedule_id in(:ids) order by"
                                    + " day_of_week",
                                Map.of(
                                        "ids",
                                        schedules.stream()
                                                .map(row -> (UUID) row.get("id"))
                                                .toList()));
        var zones =
                jdbc.queryForList(
                        "select user_id,timezone from patient_profiles where user_id in(:ids)",
                        Map.of("ids", patients));
        Map<UUID, ZoneId> timezones = new HashMap<>();
        for (var row : zones)
            timezones.put((UUID) row.get("user_id"), ZoneId.of((String) row.get("timezone")));
        var drugGroups =
                drugs.stream()
                        .collect(Collectors.groupingBy(row -> (UUID) row.get("prescription_id")));
        var scheduleGroups =
                schedules.stream()
                        .collect(Collectors.groupingBy(row -> (UUID) row.get("medication_id")));
        var dayGroups =
                days.stream().collect(Collectors.groupingBy(row -> (UUID) row.get("schedule_id")));
        List<Treatment> result = new ArrayList<>();
        for (var parent : parents) {
            UUID patientId = (UUID) parent.get("patient_id"),
                    prescription = (UUID) parent.get("id");
            LocalDate start = ((java.sql.Date) parent.get("start_date")).toLocalDate();
            LocalDate end =
                    parent.get("end_date") == null
                            ? null
                            : ((java.sql.Date) parent.get("end_date")).toLocalDate();
            LocalDate today =
                    LocalDate.now(
                            clock.withZone(
                                    timezones.getOrDefault(patientId, ZoneId.of("Africa/Cairo"))));
            List<Drug> children = new ArrayList<>();
            for (var drug : drugGroups.getOrDefault(prescription, List.of())) {
                UUID medication = (UUID) drug.get("id");
                List<Slot> slots = new ArrayList<>();
                for (var schedule : scheduleGroups.getOrDefault(medication, List.of())) {
                    UUID id = (UUID) schedule.get("id");
                    slots.add(
                            new Slot(
                                    id,
                                    schedule.get("scheduled_time").toString(),
                                    (String) schedule.get("frequency"),
                                    dayGroups.getOrDefault(id, List.of()).stream()
                                            .map(
                                                    row ->
                                                            ((Number) row.get("day_of_week"))
                                                                    .intValue())
                                            .distinct()
                                            .toList()));
                }
                boolean active = Boolean.TRUE.equals(drug.get("is_active"));
                Integer total = (Integer) drug.get("total_days");
                boolean assignable =
                        active
                                && "active".equals(parent.get("status"))
                                && (end == null || !end.isBefore(today))
                                && (total == null || start.plusDays(total).isAfter(today));
                children.add(
                        new Drug(
                                medication,
                                (String) drug.get("drug_name"),
                                (String) drug.get("dosage"),
                                (String) drug.get("instructions"),
                                active,
                                assignable,
                                total,
                                slots));
            }
            result.add(
                    new Treatment(
                            prescription,
                            patientId,
                            (String) parent.get("patient_name"),
                            (UUID) parent.get("doctor_id"),
                            (String) parent.get("doctor_name"),
                            (String) parent.get("doctor_specialty"),
                            (String) parent.get("diagnosis"),
                            (String) parent.get("notes"),
                            start,
                            end,
                            (String) parent.get("status"),
                            (String) parent.get("source"),
                            (String) parent.get("reported_prescriber"),
                            (UUID) parent.get("replaces_id"),
                            Boolean.TRUE.equals(parent.get("reminders_enabled")),
                            children));
        }
        return result;
    }
}
