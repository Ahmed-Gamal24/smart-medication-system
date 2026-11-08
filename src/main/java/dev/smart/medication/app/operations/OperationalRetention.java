package dev.smart.medication.app.operations;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
@ConditionalOnProperty(name = "app.jobs.enabled", havingValue = "true", matchIfMissing = true)
public class OperationalRetention {
    private final JdbcTemplate jdbc;

    public OperationalRetention(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Scheduled(
            fixedDelayString = "${app.retention.poll-interval:3600000}",
            initialDelayString = "${app.retention.initial-delay:60000}")
    public void cleanup() {
        jdbc.update("delete from account_action_tokens where expires_at < now()-interval '1 day'");
        jdbc.update("delete from auth_sessions where expires_at < now()-interval '7 days'");
        jdbc.update(
                "delete from request_rate_limits where window_started_at < now()-interval '2"
                        + " days'");
        jdbc.update(
                "delete from outbound_emails where created_at < now()-interval '30 days' and state"
                        + " in('sent','failed','cancelled')");
        jdbc.update(
                "update outbound_emails set state='cancelled',body_ciphertext='' where created_at <"
                        + " now()-interval '2 days' and state in('pending','sending')");
    }
}
