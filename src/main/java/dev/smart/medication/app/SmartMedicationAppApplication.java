package dev.smart.medication.app;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.data.jpa.repository.config.EnableJpaAuditing;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableJpaAuditing(dateTimeProviderRef = "utcAuditingDateTimeProvider")
@EnableScheduling
public class SmartMedicationAppApplication {

    @org.springframework.context.annotation.Bean
    org.springframework.data.auditing.DateTimeProvider utcAuditingDateTimeProvider(
            java.time.Clock clock) {
        return () -> java.util.Optional.of(java.time.LocalDateTime.now(clock));
    }

    public static void main(String[] args) {
        SpringApplication.run(SmartMedicationAppApplication.class, args);
    }
}
