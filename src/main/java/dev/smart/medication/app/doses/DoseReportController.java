package dev.smart.medication.app.doses;

import dev.smart.medication.app.auth.security.AccessPolicy;
import java.time.*;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

/** Server aggregates never infer completeness from the 500-row occurrence browser. */
@RestController
@RequestMapping("/api/dose-report")
public class DoseReportController {
    public record Counts(int taken, int late, int missed, int skipped, int pending, int cancelled) {
    }
    public record Course(UUID prescriptionId, UUID medicationId, String drugName, String dosage,
        String doctorName, String source, LocalDate startDate, LocalDate endDate, Counts counts) {}
    public record Day(LocalDate date, Counts counts) {}
    public record Report(
        AdherenceSummaryController.Summary summary, List<Course> courses, List<Day> days) {}
    private final JdbcTemplate jdbc;
    private final DoseOccurrences doses;
    private final AdherenceSummaryController summary;
    private final AccessPolicy access;
    public DoseReportController(JdbcTemplate jdbc, DoseOccurrences doses,
        AdherenceSummaryController summary, AccessPolicy access) {
        this.jdbc = jdbc;
        this.doses = doses;
        this.summary = summary;
        this.access = access;
    }
    private static final String COUNTS =
        "count(*) filter(where o.status='taken') taken, count(*) filter(where o.status='late') late, count(*) filter(where o.status='missed') missed, count(*) filter(where o.status='skipped') skipped, count(*) filter(where o.status='pending') pending,count(*) filter(where o.status='cancelled') cancelled";
    @GetMapping
    @Transactional
    public Report get(
        @RequestParam UUID patientId, @RequestParam LocalDate from, @RequestParam LocalDate to) {
        access.requirePatientRead(patientId);
        // Reuse the bounded planner and its date/ownership validation before counting.
        doses.list(patientId, from, to);
        var totals = summary.get(patientId, from, to);
        var courses = jdbc.query(
            "select o.prescription_id,o.medication_id,o.drug_name,o.dosage,p.source,p.start_date,p.end_date,d.full_name doctor_name,"
                + COUNTS
                + " from dose_occurrences o join prescriptions p on p.id=o.prescription_id left join users d on d.id=p.doctor_id where o.patient_id=? and o.local_date between ? and ? group by o.prescription_id,o.medication_id,o.drug_name,o.dosage,p.source,p.start_date,p.end_date,d.full_name order by p.start_date desc,o.drug_name,o.prescription_id,o.medication_id",
            (row, n)
                -> new Course(row.getObject("prescription_id", UUID.class),
                    row.getObject("medication_id", UUID.class), row.getString("drug_name"),
                    row.getString("dosage"), row.getString("doctor_name"), row.getString("source"),
                    row.getObject("start_date", LocalDate.class),
                    row.getObject("end_date", LocalDate.class), counts(row)),
            patientId, from, to);
        var days = jdbc.query("select o.local_date," + COUNTS
                + " from dose_occurrences o where o.patient_id=? and o.local_date between ? and ? group by o.local_date order by o.local_date desc",
            (row, n)
                -> new Day(row.getObject("local_date", LocalDate.class), counts(row)),
            patientId, from, to);
        return new Report(totals, courses, days);
    }
    private static Counts counts(java.sql.ResultSet row) throws java.sql.SQLException {
        return new Counts(row.getInt("taken"), row.getInt("late"), row.getInt("missed"),
            row.getInt("skipped"), row.getInt("pending"), row.getInt("cancelled"));
    }
}
