package dev.smart.medication.app.discovery;

import static dev.smart.medication.app.discovery.DirectoryModels.*;

import dev.smart.medication.app.auth.security.CurrentUser;
import dev.smart.medication.app.reference.EgyptCareCatalog;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;

/** A consistent read snapshot prevents mixing branch publication states within one response. */
@Service
@Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
public class DirectoryService {
    private final DirectoryRepository clinics;
    private final CurrentUser current;
    private final EgyptCareCatalog catalog;

    public DirectoryService(
            DirectoryRepository clinics, CurrentUser current, EgyptCareCatalog catalog) {
        this.clinics = clinics;
        this.current = current;
        this.catalog = catalog;
    }

    /** Public ODbL data only; this intentionally requires no account or clinical consent. */
    public OpenDataPage openData(UUID after, int limit) {
        if (limit < 1 || limit > 1000) throw new IllegalArgumentException("Invalid export limit");
        var rows = clinics.openData(after, limit + 1);
        var page = rows.stream().limit(limit).toList();
        return new OpenDataPage(
                "© OpenStreetMap contributors",
                "ODbL-1.0",
                "https://www.openstreetmap.org/copyright",
                page,
                rows.size() > limit ? (UUID) page.getLast().get("id") : null);
    }

    public List<String> specialties(int catalogVersion) {
        current.get();
        return clinics.specialties(catalogVersion >= 2);
    }

    public Doctor doctor(UUID id, int catalogVersion) {
        current.get();
        return clinics.doctor(id, catalogVersion >= 2).orElseThrow(PracticeService::missing);
    }

    public DirectoryPage search(
            int catalogVersion,
            String specialty,
            String area,
            String governorate,
            String name,
            Double latitude,
            Double longitude,
            int limit,
            long offset) {
        current.get();
        if (specialty.length() > 255
                || area.length() > 120
                || name.length() > 255
                || (latitude == null) != (longitude == null)
                || (latitude != null
                        && (!Double.isFinite(latitude)
                                || !Double.isFinite(longitude)
                                || Math.abs(latitude) > 90
                                || Math.abs(longitude) > 180)))
            throw new IllegalArgumentException("Invalid directory filters");
        if (!governorate.isBlank()) catalog.requireGovernorate(governorate);
        return clinics.search(
                catalogVersion >= 2,
                catalog.specialtyAliases(specialty),
                area.trim(),
                governorate,
                name.trim(),
                latitude,
                longitude,
                limit,
                offset);
    }
}
