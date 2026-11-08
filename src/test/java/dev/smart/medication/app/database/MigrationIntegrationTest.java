package dev.smart.medication.app.database;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import dev.smart.medication.app.support.IsolatedPostgresDatabase;

import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.FlywayException;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.core.env.Environment;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.UUID;

import javax.sql.DataSource;

@SpringBootTest
@IsolatedPostgresDatabase
class MigrationIntegrationTest {
    @Autowired private DataSource testDatabase;
    @Autowired private Environment environment;
    private String databaseName;
    private DriverManagerDataSource isolated;
    private JdbcTemplate jdbc;

    @BeforeEach
    void createIndependentDatabaseOnTestServer() throws Exception {
        databaseName = "migration_test_" + UUID.randomUUID().toString().replace("-", "");
        String url;
        try (var connection = testDatabase.getConnection()) {
            url = connection.getMetaData().getURL();
            connection.createStatement().execute("create database " + databaseName);
        }
        url = url.replaceFirst("/[^/?]+(\\?.*)?$", "/" + databaseName + "$1");
        isolated =
                new DriverManagerDataSource(
                        url,
                        environment.getRequiredProperty("spring.datasource.username"),
                        environment.getRequiredProperty("spring.datasource.password"));
        jdbc = new JdbcTemplate(isolated);
    }

    @AfterEach
    void removeOnlyGeneratedDatabase() throws Exception {
        if (databaseName != null) {
            try (var connection = testDatabase.getConnection();
                    var statement = connection.createStatement()) {
                statement.execute("drop database if exists " + databaseName + " with (force)");
            }
        }
    }

    @Test
    void freshDatabaseReceivesVerifiedBaselineAndAllUpgrades() {
        Flyway flyway = migrations();
        flyway.migrate();
        flyway.validate();
        assertThat(
                        jdbc.queryForObject(
                                "select count(*) from information_schema.tables where table_schema"
                                        + " = 'public' and table_name = 'auth_sessions'",
                                Integer.class))
                .isEqualTo(1);
        assertThat(jdbc.queryForObject("select count(*) from users", Integer.class)).isZero();
        assertThat(flyway.migrate().migrationsExecuted).isZero();
    }

    @Test
    void existingDatabaseRequiresExplicitAdoptionAndPreservesRecords() {
        Flyway.configure().dataSource(isolated).target("1").load().migrate();
        jdbc.execute("drop table flyway_schema_history");
        UUID user = UUID.randomUUID();
        jdbc.update(
                "insert into users(id, full_name, email, password_hash, role) values (?, 'Preserve"
                        + " Me', ?, 'legacy-hash', 'patient')",
                user,
                user + "@example.com");
        assertThatThrownBy(() -> migrations().migrate()).isInstanceOf(FlywayException.class);
        Flyway adopted = Flyway.configure().dataSource(isolated).baselineVersion("1").load();
        adopted.baseline();
        adopted.migrate();
        assertThat(
                        jdbc.queryForObject(
                                "select full_name from users where id = ?", String.class, user))
                .isEqualTo("Preserve Me");
        assertThat(
                        jdbc.queryForObject(
                                "select security_version from users where id = ?",
                                Long.class,
                                user))
                .isZero();
    }

    @Test
    void schemaHistoryDetectsChangedAppliedMigration() {
        migrations().migrate();
        jdbc.update("update flyway_schema_history set checksum = checksum + 1 where version = '2'");
        assertThatThrownBy(() -> migrations().validate()).isInstanceOf(FlywayException.class);
    }

    @Test
    void failingUpgradeRollsBackItsSchemaChanges() throws Exception {
        migrations().migrate();
        Path directory = Files.createTempDirectory("medication-failed-migration-");
        Path script = directory.resolve("V999999__rollback_probe.sql");
        try {
            Files.writeString(
                    script, "create table public.rollback_probe(id integer);\nselect 1/0;\n");
            Flyway broken =
                    Flyway.configure()
                            .dataSource(isolated)
                            .locations("classpath:db/migration", "filesystem:" + directory)
                            .load();
            assertThatThrownBy(broken::migrate).isInstanceOf(FlywayException.class);
            assertThat(
                            jdbc.queryForObject(
                                    "select count(*) from information_schema.tables where"
                                            + " table_schema = 'public' and table_name ="
                                            + " 'rollback_probe'",
                                    Integer.class))
                    .isZero();
            migrations().validate();
        } finally {
            Files.deleteIfExists(script);
            Files.deleteIfExists(directory);
        }
    }

    private Flyway migrations() {
        return Flyway.configure().dataSource(isolated).cleanDisabled(true).load();
    }
}
