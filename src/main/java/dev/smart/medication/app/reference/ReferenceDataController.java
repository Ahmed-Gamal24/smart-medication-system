package dev.smart.medication.app.reference;

import dev.smart.medication.app.auth.security.CurrentUser;

import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/reference-data")
public class ReferenceDataController {
    private final EgyptCareCatalog catalog;
    private final CurrentUser current;

    public ReferenceDataController(EgyptCareCatalog catalog, CurrentUser current) {
        this.catalog = catalog;
        this.current = current;
    }

    @GetMapping("/egypt-care")
    public EgyptCareCatalog.Data egyptCare() {
        current.get();
        return catalog.data();
    }
}
