package dev.smart.medication.app.doses;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.Clock;
import java.time.LocalDate;
import java.util.UUID;

@Component
@ConditionalOnProperty(name = "app.jobs.enabled", havingValue = "true", matchIfMissing = true)
public class DoseWorker {
    private static final Logger log = LoggerFactory.getLogger(DoseWorker.class);
    private final JdbcTemplate jdbc;
    private final DosePlanner planner;
    private final DoseLifecycle lifecycle;
    private final Clock clock;
    private UUID cursor = new UUID(0, 0);

    public DoseWorker(
            JdbcTemplate jdbc, DosePlanner planner, DoseLifecycle lifecycle, Clock clock) {
        this.jdbc = jdbc;
        this.planner = planner;
        this.lifecycle = lifecycle;
        this.clock = clock;
    }

    @Scheduled(fixedDelayString = "${app.doses.poll-interval:30000}")
    public void process() {
        var patients =
                jdbc.query(
                        "select id from users where role = 'patient' and is_active and"
                                + " email_verified and id > ? order by id limit 100",
                        (row, number) -> row.getObject(1, UUID.class),
                        cursor);
        for (UUID patient : patients) {
            try {
                LocalDate today = LocalDate.now(clock.withZone(planner.timezone(patient)));
                planner.plan(patient, today.minusDays(7), today.plusDays(7));
                lifecycle.processPatient(patient);
            } catch (RuntimeException ex) {
                log.error(
                        "Dose processing failed for patient {} ({})",
                        patient,
                        ex.getClass().getSimpleName());
            }
            cursor = patient;
        }
        if (patients.size() < 100) cursor = new UUID(0, 0);
    }
}
