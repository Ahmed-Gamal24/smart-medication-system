package dev.smart.medication.app.discovery;

import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;

import java.time.Duration;
import java.util.*;

/** Machine-readable ODbL extract. Never exports platform accounts or clinical information. */
@RestController
public class OpenDirectoryController {
    private final JdbcTemplate jdbc;

    public OpenDirectoryController(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @GetMapping("/api/doctor-directory/open-data")
    public ResponseEntity<Map<String, Object>> data(
            @RequestParam(defaultValue = "100") int limit,
            @RequestParam(defaultValue = "00000000-0000-0000-0000-000000000000") UUID after) {
        if (limit < 1 || limit > 1000) throw new IllegalArgumentException("Invalid export limit");
        var rows =
                jdbc.queryForList(
                        """
select l.id,p.name,p.specialty,l.source_id,l.source_url,l.source_updated_at,
       l.governorate,l.governorate_source,l.area,l.address,l.phone,l.latitude,l.longitude,l.raw_hours,l.raw_specialty,
       i.dataset_url,i.dataset_sha256,i.imported_at
from directory_locations l join directory_providers p on p.id=l.provider_id
join directory_imports i on i.id=l.import_id
where l.source='osm' and l.active and p.published and not p.suppressed
  and p.linked_doctor_user_id is null and l.id>?
order by l.id limit ?
""",
                        after,
                        limit + 1);
        var page = rows.stream().limit(limit).toList();
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("attribution", "© OpenStreetMap contributors");
        body.put("license", "ODbL-1.0");
        body.put("licenseUrl", "https://www.openstreetmap.org/copyright");
        body.put("items", page);
        body.put("next", rows.size() > limit ? page.getLast().get("id") : null);
        return ResponseEntity.ok()
                .cacheControl(CacheControl.maxAge(Duration.ofMinutes(5)))
                .body(body);
    }
}
