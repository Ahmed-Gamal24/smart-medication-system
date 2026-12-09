package dev.smart.medication.app.discovery;

import dev.smart.medication.app.discovery.DirectoryModels.OpenDataPage;

import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.Duration;
import java.util.UUID;

/** Machine-readable ODbL extract. Never exports platform accounts or clinical information. */
@RestController
public class OpenDirectoryController {
    private final DirectoryService directory;

    public OpenDirectoryController(DirectoryService directory) {
        this.directory = directory;
    }

    @GetMapping("/api/doctor-directory/open-data")
    public ResponseEntity<OpenDataPage> data(
            @RequestParam(defaultValue = "100") int limit,
            @RequestParam(defaultValue = "00000000-0000-0000-0000-000000000000") UUID after) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.maxAge(Duration.ofMinutes(5)))
                .body(directory.openData(after, limit));
    }
}
