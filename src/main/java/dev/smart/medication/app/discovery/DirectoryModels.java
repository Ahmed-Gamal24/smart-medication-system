package dev.smart.medication.app.discovery;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;

import java.time.LocalTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/** Public projections deliberately exclude credentials, email and patient relationships. */
public final class DirectoryModels {
    private DirectoryModels() {}

    public record Hours(@Min(1) @Max(7) int day, @NotNull LocalTime from, @NotNull LocalTime to) {}

    public record Clinic(
            UUID id,
            String name,
            String governorate,
            String area,
            String address,
            String phone,
            double latitude,
            double longitude,
            String timezone,
            boolean published,
            int revision,
            List<Hours> hours) {}

    public record ClinicWrite(
            @NotBlank @Size(max = 120) String name,
            @NotBlank @Size(max = 40) String governorate,
            @NotBlank @Size(max = 120) String area,
            @NotBlank @Size(max = 500) String address,
            @NotBlank @Pattern(regexp = "[+0-9() .-]{5,40}") String phone,
            @NotNull @DecimalMin("-90") @DecimalMax("90") Double latitude,
            @NotNull @DecimalMin("-180") @DecimalMax("180") Double longitude,
            @NotBlank @Size(max = 80) String timezone,
            boolean published,
            @Min(0) int revision,
            @NotNull @Size(min = 1, max = 7) List<@NotNull @Valid Hours> hours) {}

    public record Doctor(
            UUID id, String name, String specialty, String bio, List<Clinic> clinics) {}

    public record Listing(
            UUID id,
            String name,
            String specialty,
            Clinic clinic,
            int clinicCount,
            Double distanceKm,
            List<Clinic> clinics) {}

    public record DirectoryPage(List<Listing> items, boolean hasMore) {}

    public record OpenDataPage(
            String attribution,
            String license,
            String licenseUrl,
            List<Map<String, Object>> items,
            UUID next) {}

    public record Practice(
            boolean visible, String name, String specialty, String bio, List<Clinic> clinics) {}

    public record ProfileWrite(@Size(max = 2000) String bio) {}

    public record Visibility(boolean visible) {}
}
