package dev.smart.medication.app.records;
import dev.smart.medication.app.auth.security.AccessPolicy;
import dev.smart.medication.app.common.ListWindow;
import java.time.OffsetDateTime;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
@RestController
@RequestMapping("/api/treatments/{id}/versions")
public class TreatmentVersionController {
    public record Version(int revision, OffsetDateTime recordedAt, UUID actorId, boolean baseline,
        JsonNode snapshot) {}
    private final JdbcTemplate jdbc;
    private final AccessPolicy access;
    private final JsonMapper json;
    public TreatmentVersionController(JdbcTemplate jdbc, AccessPolicy access, JsonMapper json) {
        this.jdbc = jdbc;
        this.access = access;
        this.json = json;
    }
    @GetMapping
    public List<Version> list(@PathVariable UUID id) {
        access.requirePrescriptionRead(id);
        var page = ListWindow.request();
        return jdbc.query(
            "select * from treatment_versions where prescription_id=? order by revision desc limit ? offset ?",
            (row, n)
                -> new Version(row.getInt("revision"),
                    row.getObject("recorded_at", OffsetDateTime.class),
                    row.getObject("actor_id", UUID.class), row.getBoolean("baseline"),
                    json.readTree(row.getString("snapshot"))),
            id, page.getPageSize(), page.getOffset());
    }
}
