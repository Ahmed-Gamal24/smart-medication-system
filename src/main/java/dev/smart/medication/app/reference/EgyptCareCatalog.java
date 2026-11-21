package dev.smart.medication.app.reference;

import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;

import tools.jackson.databind.json.JsonMapper;

import java.util.*;

/** Stable selection values shared with the mobile packaged reference data. */
@Component
public class EgyptCareCatalog {
    public record Option(String code, String en, String ar, List<String> aliases) {}

    public record Data(String timezone, List<Option> specialties, List<Option> governorates) {}

    private final Data data;

    public EgyptCareCatalog(JsonMapper json) throws java.io.IOException {
        try (var input = new ClassPathResource("reference-data/egypt-care.json").getInputStream()) {
            data = json.readValue(input, Data.class);
        }
    }

    public Data data() {
        return data;
    }

    private static String key(String text) {
        return text.strip().toLowerCase(Locale.ROOT);
    }

    private boolean matches(Option option, String text) {
        return aliases(option).contains(key(text));
    }

    private List<String> aliases(Option option) {
        var values = new ArrayList<>(option.aliases());
        Collections.addAll(values, option.code(), option.en(), option.ar());
        return values.stream().map(EgyptCareCatalog::key).distinct().toList();
    }

    public Option specialty(String value) {
        return data.specialties().stream()
                .filter(o -> matches(o, value))
                .findFirst()
                .orElseThrow(() -> new IllegalArgumentException("Choose a listed specialty"));
    }

    public String[] specialtyAliases(String value) {
        return value.isBlank() ? new String[0] : aliases(specialty(value)).toArray(String[]::new);
    }

    public void requireGovernorate(String value) {
        if (value == null || data.governorates().stream().noneMatch(o -> o.code().equals(value)))
            throw new IllegalArgumentException("Choose an Egyptian governorate");
    }
}
