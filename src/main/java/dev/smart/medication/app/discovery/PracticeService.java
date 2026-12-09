package dev.smart.medication.app.discovery;

import static dev.smart.medication.app.discovery.DirectoryModels.*;

import dev.smart.medication.app.auth.security.CurrentUser;
import dev.smart.medication.app.common.AuditService;
import dev.smart.medication.app.reference.EgyptCareCatalog;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.*;

@Service
@Transactional
public class PracticeService {
    private final ClinicRepository clinics;
    private final CurrentUser current;
    private final AuditService audit;
    private final EgyptCareCatalog catalog;

    public PracticeService(
            ClinicRepository clinics,
            CurrentUser current,
            AuditService audit,
            EgyptCareCatalog catalog) {
        this.clinics = clinics;
        this.current = current;
        this.audit = audit;
        this.catalog = catalog;
    }

    private UUID doctor() {
        current.requireRole("doctor");
        current.requireVerifiedEmail();
        UUID id = current.id();
        // All commands for one practice serialize, including new-branch capacity and stale edits.
        CurrentUser.require(clinics.lockDoctor(id));
        return id;
    }

    public Practice own() {
        UUID id = doctor();
        return snapshot(id);
    }

    public Practice visibility(boolean visible) {
        UUID id = doctor();
        clinics.visibility(id, visible);
        audit.record("doctor_directory_visibility", id, id, Map.of("visible", visible));
        return snapshot(id);
    }

    public Practice profile(ProfileWrite value) {
        UUID id = doctor();
        clinics.bio(id, value.bio() == null ? null : value.bio().trim());
        audit.record("doctor_public_profile_updated", id, id, Map.of());
        return snapshot(id);
    }

    private Practice snapshot(UUID id) {
        var identity = clinics.identity(id);
        return new Practice(
                clinics.visible(id),
                identity.name(),
                identity.specialty(),
                identity.bio(),
                clinics.clinics(id, false));
    }

    public Clinic save(UUID id, ClinicWrite value) {
        UUID doctor = doctor();
        catalog.requireGovernorate(value.governorate());
        if (!catalog.data().timezone().equals(value.timezone()))
            throw new IllegalArgumentException("Egyptian clinics use Africa/Cairo");
        var days = new HashSet<Integer>();
        for (Hours hour : value.hours()) {
            if (!days.add(hour.day())
                    || hour.from().equals(hour.to())
                    || hour.from().getSecond() != 0
                    || hour.to().getSecond() != 0
                    || hour.from().getNano() != 0
                    || hour.to().getNano() != 0)
                throw new IllegalArgumentException("Invalid clinic hours");
        }
        if (clinics.referenceId(id)) throw missing();
        Optional<UUID> owner = clinics.owner(id);
        if (owner.isPresent() && !owner.get().equals(doctor)) throw missing();
        List<Clinic> own = clinics.clinics(doctor, false);
        Clinic existing = own.stream().filter(c -> c.id().equals(id)).findFirst().orElse(null);
        if ((existing == null && value.revision() != 0)
                || (existing != null && existing.revision() != value.revision()))
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT, "Clinic changed; refresh before editing");
        if (existing == null && own.size() >= 20)
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT, "A practice can have at most 20 clinics");
        clinics.save(id, doctor, value);
        audit.record(
                "doctor_clinic_saved",
                doctor,
                doctor,
                Map.of("clinicId", id, "published", value.published()));
        return clinics.clinics(doctor, false).stream()
                .filter(c -> c.id().equals(id))
                .findFirst()
                .orElseThrow();
    }

    public void delete(UUID id, int revision) {
        UUID doctor = doctor();
        Clinic clinic =
                clinics.clinics(doctor, false).stream()
                        .filter(c -> c.id().equals(id))
                        .findFirst()
                        .orElseThrow(PracticeService::missing);
        if (clinic.revision() != revision)
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT, "Clinic changed; refresh before deleting");
        clinics.delete(id);
        audit.record("doctor_clinic_deleted", doctor, doctor, Map.of("clinicId", id));
    }

    static ResponseStatusException missing() {
        return new ResponseStatusException(HttpStatus.NOT_FOUND, "Clinic or doctor not found");
    }
}
