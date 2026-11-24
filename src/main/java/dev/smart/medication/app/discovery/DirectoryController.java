package dev.smart.medication.app.discovery;

import static dev.smart.medication.app.discovery.DirectoryModels.*;

import dev.smart.medication.app.common.ListWindow;

import jakarta.validation.Valid;

import org.springframework.web.bind.annotation.*;

import java.util.*;

@RestController
@RequestMapping("/api")
public class DirectoryController {
    private final PracticeService practice;
    private final DirectoryService directory;

    public DirectoryController(PracticeService practice, DirectoryService directory) {
        this.practice = practice;
        this.directory = directory;
    }

    @GetMapping("/doctor-directory")
    public DirectoryPage search(
            @RequestParam(defaultValue = "1") int catalogVersion,
            @RequestParam(defaultValue = "") String specialty,
            @RequestParam(defaultValue = "") String area,
            @RequestParam(defaultValue = "") String governorate,
            @RequestParam(defaultValue = "") String name,
            @RequestParam(required = false) Double latitude,
            @RequestParam(required = false) Double longitude) {
        var window = ListWindow.request();
        return directory.search(
                catalogVersion,
                specialty,
                area,
                governorate,
                name,
                latitude,
                longitude,
                window.getPageSize(),
                window.getOffset());
    }

    @GetMapping("/doctor-directory/specialties")
    public List<String> specialties(@RequestParam(defaultValue = "1") int catalogVersion) {
        return directory.specialties(catalogVersion);
    }

    @GetMapping("/doctor-directory/{id}")
    public Doctor doctor(
            @PathVariable UUID id, @RequestParam(defaultValue = "1") int catalogVersion) {
        return directory.doctor(id, catalogVersion);
    }

    @GetMapping("/my-practice")
    public Practice own() {
        return practice.own();
    }

    @PutMapping("/my-practice/profile")
    public Practice profile(@Valid @RequestBody ProfileWrite value) {
        return practice.profile(value);
    }

    @PutMapping("/my-practice/visibility")
    public Practice visibility(@Valid @RequestBody Visibility value) {
        return practice.visibility(value.visible());
    }

    @PutMapping("/my-practice/clinics/{id}")
    public Clinic save(@PathVariable UUID id, @Valid @RequestBody ClinicWrite value) {
        return practice.save(id, value);
    }

    @DeleteMapping("/my-practice/clinics/{id}")
    public void delete(@PathVariable UUID id, @RequestParam int revision) {
        practice.delete(id, revision);
    }
}
