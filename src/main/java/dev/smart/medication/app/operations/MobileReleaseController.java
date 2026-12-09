package dev.smart.medication.app.operations;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.Duration;

/** Promote only after the signed APK is available. A release never forces account logout. */
@RestController
public class MobileReleaseController {
    public record Release(
            String applicationId, int versionCode, String version, String downloadPage) {}

    private final Release preview;

    public MobileReleaseController(
            @Value("${app.mobile.preview.version-code:7}") int versionCode,
            @Value("${app.mobile.preview.version:0.7.0}") String version) {
        if (versionCode < 1 || !version.matches("[0-9]+\\.[0-9]+\\.[0-9]+"))
            throw new IllegalArgumentException("Invalid published mobile release");
        preview =
                new Release(
                        "dev.smartmedication.preview",
                        versionCode,
                        version,
                        "https://ahmed-gamal24.github.io/dawak-app/#download");
    }

    @GetMapping("/api/mobile-releases/android/preview")
    public ResponseEntity<Release> preview() {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.maxAge(Duration.ofMinutes(15)))
                .body(preview);
    }
}
