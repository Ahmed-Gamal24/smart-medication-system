package dev.smart.medication.app.common;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import tools.jackson.databind.json.JsonMapper;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
public class AuditService {
    private final JdbcTemplate jdbc;
    private final JsonMapper json;

    public AuditService(JdbcTemplate jdbc, JsonMapper json) {
        this.jdbc = jdbc;
        this.json = json;
    }

    public void record(String type, UUID actor, UUID target, Map<String, ?> details) {
        jdbc.update(
                "insert into audit_events(id, actor_user_id, target_user_id, event_type, details)"
                        + " values (?, ?, ?, ?, ?::jsonb)",
                UUID.randomUUID(),
                actor,
                target,
                type,
                json.writeValueAsString(details));
    }

    public record Event(
            UUID id,
            UUID actorId,
            UUID targetId,
            String eventType,
            OffsetDateTime occurredAt,
            Object details) {}

    public List<Event> latest(int limit, int offset) {
        return jdbc.query(
                "select * from audit_events order by occurred_at desc, id limit ? offset ?",
                (row, number) ->
                        new Event(
                                row.getObject("id", UUID.class),
                                row.getObject("actor_user_id", UUID.class),
                                row.getObject("target_user_id", UUID.class),
                                row.getString("event_type"),
                                row.getObject("occurred_at", OffsetDateTime.class),
                                json.readTree(row.getString("details"))),
                limit,
                offset);
    }
}
