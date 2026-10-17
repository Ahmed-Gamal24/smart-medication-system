package dev.smart.medication.app.database;

import static org.assertj.core.api.Assertions.*;

import dev.smart.medication.app.common.SecretCipher;
import dev.smart.medication.app.support.IsolatedPostgresDatabase;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.core.env.Environment;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;

import java.net.URI;
import java.nio.file.*;
import java.util.*;
import java.util.concurrent.TimeUnit;

import javax.sql.DataSource;

@SpringBootTest
@IsolatedPostgresDatabase
class BackupRestoreIntegrationTest {
    @Autowired DataSource database;
    @Autowired Environment environment;
    @Autowired SecretCipher cipher;

    @Test
    void customFormatDumpRestoresDataForeignKeysMigrationHistoryAndEncryptedDelivery()
            throws Exception {
        var admin = new JdbcTemplate(database);
        String suffix = UUID.randomUUID().toString().replace("-", "");
        String source = "restore_source_" + suffix, target = "restore_target_" + suffix;
        String url;
        try (var connection = database.getConnection()) {
            url = connection.getMetaData().getURL();
        }
        Path archive = Files.createTempFile("medication-dummy-restore-", ".dump"),
                errors = Files.createTempFile("medication-restore-stderr-", ".log");
        List<String> created = new ArrayList<>();
        try {
            for (String name : List.of(source, target)) {
                admin.execute("create database " + name);
                created.add(name);
            }
            var sourceDatabase = dataSource(url, source);
            Flyway.configure().dataSource(sourceDatabase).load().migrate();
            var sourceJdbc = new JdbcTemplate(sourceDatabase);
            UUID user = UUID.randomUUID(), email = UUID.randomUUID();
            sourceJdbc.update(
                    "insert into users(id,full_name,email,password_hash,role) values(?,'Restore"
                        + " probe',?,'test-only','patient')",
                    user,
                    user + "@example.com");
            sourceJdbc.update(
                    "insert into patient_profiles(user_id,timezone) values(?,'Africa/Cairo')",
                    user);
            sourceJdbc.update(
                    "insert into"
                        + " outbound_emails(id,user_id,purpose,recipient,subject,body_ciphertext)"
                        + " values(?,?,'verify_email',?,'Restore probe',?)",
                    email,
                    user,
                    user + "@example.com",
                    cipher.encrypt("restore-probe-secret", email));
            run(
                    command(
                            "pg_dump",
                            url,
                            List.of(
                                    "--format=custom",
                                    "--no-owner",
                                    "--no-acl",
                                    "--dbname=" + source)),
                    null,
                    archive,
                    errors);
            assertThat(Files.size(archive)).isPositive();
            run(
                    command(
                            "pg_restore",
                            url,
                            List.of(
                                    "--exit-on-error",
                                    "--single-transaction",
                                    "--no-owner",
                                    "--no-acl",
                                    "--dbname=" + target)),
                    archive,
                    null,
                    errors);
            var restoredDatabase = dataSource(url, target);
            var restored = new JdbcTemplate(restoredDatabase);
            assertThat(
                            restored.queryForObject(
                                    "select full_name from users where id=?", String.class, user))
                    .isEqualTo("Restore probe");
            assertThat(
                            restored.queryForObject(
                                    "select timezone from patient_profiles where user_id=?",
                                    String.class,
                                    user))
                    .isEqualTo("Africa/Cairo");
            assertThat(
                            cipher.decrypt(
                                    restored.queryForObject(
                                            "select body_ciphertext from outbound_emails where"
                                                + " id=?",
                                            String.class,
                                            email),
                                    email))
                    .isEqualTo("restore-probe-secret");
            assertThatThrownBy(
                            () ->
                                    restored.update(
                                            "insert into patient_profiles(user_id) values(?)",
                                            UUID.randomUUID()))
                    .isInstanceOf(org.springframework.dao.DataIntegrityViolationException.class);
            Flyway flyway = Flyway.configure().dataSource(restoredDatabase).load();
            flyway.validate();
            assertThat(flyway.migrate().migrationsExecuted).isZero();
        } finally {
            for (String name : created) admin.execute("drop database " + name + " with(force)");
            Files.deleteIfExists(archive);
            Files.deleteIfExists(errors);
        }
    }

    private DriverManagerDataSource dataSource(String url, String database) {
        return new DriverManagerDataSource(
                url.replaceFirst("/[^/?]+(\\?.*)?$", "/" + database + "$1"),
                environment.getRequiredProperty("spring.datasource.username"),
                environment.getRequiredProperty("spring.datasource.password"));
    }

    private List<String> command(String binary, String url, List<String> arguments) {
        List<String> command = new ArrayList<>();
        String directory = System.getenv("TEST_POSTGRES_BIN_DIR");
        if (directory != null) {
            URI uri = URI.create(url.substring(5));
            command.add(Path.of(directory, binary).toString());
            command.addAll(
                    List.of(
                            "--host=" + uri.getHost(),
                            "--port=" + uri.getPort(),
                            "--username="
                                    + environment.getRequiredProperty(
                                            "spring.datasource.username")));
        } else {
            command.addAll(
                    List.of(
                            "docker",
                            "compose",
                            "-p",
                            System.getenv()
                                    .getOrDefault("TEST_POSTGRES_PROJECT", "smart-medication-test"),
                            "-f",
                            "compose.test.yaml",
                            "exec",
                            "-T",
                            "db",
                            binary,
                            "--username=postgres"));
        }
        command.addAll(arguments);
        return command;
    }

    private void run(List<String> command, Path input, Path output, Path errors) throws Exception {
        var builder = new ProcessBuilder(command);
        builder.environment()
                .put("PGPASSWORD", environment.getRequiredProperty("spring.datasource.password"));
        builder.redirectError(errors.toFile());
        if (input != null) builder.redirectInput(input.toFile());
        if (output != null) builder.redirectOutput(output.toFile());
        else builder.redirectOutput(ProcessBuilder.Redirect.DISCARD);
        Process process = builder.start();
        if (!process.waitFor(45, TimeUnit.SECONDS)) {
            process.destroyForcibly();
            throw new AssertionError("Test backup/restore process timed out");
        }
        assertThat(process.exitValue()).as(Files.readString(errors)).isZero();
    }
}
