package dev.smart.medication.app.hardware;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
@ConditionalOnProperty(name = "app.jobs.enabled", havingValue = "true", matchIfMissing = true)
public class HardwareMaintenance {
    private final JdbcTemplate jdbc;

    public HardwareMaintenance(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Scheduled(fixedDelay = 30000)
    public void expireOnlineStatus() {
        jdbc.update(
                "update smart_boxes set is_online=false where is_online and (last_seen_at is null"
                    + " or last_seen_at<now()-interval '90 seconds')");
    }
}
