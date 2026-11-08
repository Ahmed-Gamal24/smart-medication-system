package dev.smart.medication.app.doses;

import dev.smart.medication.app.auth.security.AccessPolicy;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.*;
import java.util.UUID;

@RestController
@RequestMapping("/api/adherence-summary")
public class AdherenceSummaryController {
    public record Summary(
            UUID patientId,
            LocalDate from,
            LocalDate to,
            int scheduled,
            int pending,
            int taken,
            int late,
            int missed,
            int skipped,
            int cancelled,
            int evaluated,
            BigDecimal confirmedPercentage,
            BigDecimal onTimePercentage) {}

    private final JdbcTemplate jdbc;
    private final AccessPolicy access;

    public AdherenceSummaryController(JdbcTemplate jdbc, AccessPolicy access) {
        this.jdbc = jdbc;
        this.access = access;
    }

    @GetMapping
    public Summary get(
            @RequestParam UUID patientId,
            @RequestParam LocalDate from,
            @RequestParam LocalDate to) {
        access.requirePatientRead(patientId);
        if (to.isBefore(from) || from.plusDays(90).isBefore(to))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Choose at most 91 dates");
        var counts =
                jdbc.queryForMap(
                        """
                        select count(*) as scheduled,
                          count(*) filter(where status = 'pending') as pending,
                          count(*) filter(where status = 'taken') as taken,
                          count(*) filter(where status = 'late') as late,
                          count(*) filter(where status = 'missed') as missed,
                          count(*) filter(where status = 'skipped') as skipped,
                          count(*) filter(where status = 'cancelled') as cancelled
                        from dose_occurrences where patient_id = ? and local_date between ? and ?
                        """,
                        patientId,
                        from,
                        to);
        int taken = count(counts, "taken"),
                late = count(counts, "late"),
                missed = count(counts, "missed"),
                skipped = count(counts, "skipped");
        int evaluated = taken + late + missed + skipped;
        return new Summary(
                patientId,
                from,
                to,
                count(counts, "scheduled"),
                count(counts, "pending"),
                taken,
                late,
                missed,
                skipped,
                count(counts, "cancelled"),
                evaluated,
                percentage(taken + late, evaluated),
                percentage(taken, evaluated));
    }

    private int count(java.util.Map<String, Object> counts, String key) {
        return ((Number) counts.get(key)).intValue();
    }

    private BigDecimal percentage(int numerator, int denominator) {
        return denominator == 0
                ? null
                : BigDecimal.valueOf(numerator * 100L)
                        .divide(BigDecimal.valueOf(denominator), 2, RoundingMode.HALF_UP);
    }
}
