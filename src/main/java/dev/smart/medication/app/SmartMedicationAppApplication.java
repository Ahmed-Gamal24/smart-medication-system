package dev.smart.medication.app;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.data.jpa.repository.config.EnableJpaAuditing;

@SpringBootApplication
@EnableJpaAuditing
public class SmartMedicationAppApplication {

	public static void main(String[] args) {
		SpringApplication.run(SmartMedicationAppApplication.class, args);
	}

}
