package dev.smart.medication.app;

import static org.assertj.core.api.Assertions.assertThat;

import dev.smart.medication.app.support.IsolatedPostgresDatabase;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

import javax.sql.DataSource;

@SpringBootTest(
        properties = {
            "spring.flyway.url=jdbc:postgresql://127.0.0.1:1/unrelated_database",
            "spring.flyway.user=unrelated_user",
            "spring.flyway.password=unrelated_password"
        })
@IsolatedPostgresDatabase
class SmartMedicationAppApplicationTests {
    @Autowired private DataSource database;
    @Autowired private Flyway flyway;

    @Test
    void migrationsUseTheIsolatedTestDatabaseDespiteUnrelatedConfiguration() throws Exception {
        try (var application = database.getConnection();
                var migrations = flyway.getConfiguration().getDataSource().getConnection()) {
            assertThat(migrations.getMetaData().getURL())
                    .isEqualTo(application.getMetaData().getURL());
            assertThat(migrations.getMetaData().getUserName())
                    .isEqualTo(application.getMetaData().getUserName());
        }
    }
}
