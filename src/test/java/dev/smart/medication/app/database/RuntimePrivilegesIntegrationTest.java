package dev.smart.medication.app.database;

import static org.assertj.core.api.Assertions.*;

import dev.smart.medication.app.support.IsolatedPostgresDatabase;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.core.env.Environment;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;

import java.util.UUID;

import javax.sql.DataSource;

@SpringBootTest
@IsolatedPostgresDatabase
class RuntimePrivilegesIntegrationTest {
    @Autowired DataSource testDatabase;
    @Autowired Environment environment;

    @Test
    void migrationOwnerCanUpgradeWhileRuntimeCannotChangeSchemaHistoryOrAudit() throws Exception {
        var admin = new JdbcTemplate(testDatabase);
        // Fixed role is the production callback contract; never overwrite an existing cluster role.
        assertThat(
                        admin.queryForObject(
                                "select count(*) from pg_roles where rolname in"
                                        + " ('medication_runtime','medication_migrator')",
                                Integer.class))
                .isZero();
        String database = "privilege_test_" + UUID.randomUUID().toString().replace("-", "");
        String url;
        try (var connection = testDatabase.getConnection()) {
            url =
                    connection
                            .getMetaData()
                            .getURL()
                            .replaceFirst("/[^/?]+(\\?.*)?$", "/" + database + "$1");
        }
        boolean created = false;
        try {
            admin.execute(
                    "create role medication_migrator login nosuperuser nocreatedb nocreaterole"
                            + " password 'isolated-migrator-test-password'");
            admin.execute(
                    "create role medication_runtime login nosuperuser nocreatedb nocreaterole"
                            + " password 'isolated-runtime-test-password'");
            admin.execute("create database " + database + " owner medication_migrator");
            created = true;
            var setup =
                    new JdbcTemplate(
                            new DriverManagerDataSource(
                                    url,
                                    environment.getRequiredProperty("spring.datasource.username"),
                                    environment.getRequiredProperty("spring.datasource.password")));
            setup.execute("alter schema public owner to medication_migrator");
            setup.execute("revoke all on schema public from public");
            var owner =
                    new DriverManagerDataSource(
                            url, "medication_migrator", "isolated-migrator-test-password");
            Flyway.configure().dataSource(owner).load().migrate();
            var runtime =
                    new JdbcTemplate(
                            new DriverManagerDataSource(
                                    url, "medication_runtime", "isolated-runtime-test-password"));
            assertThat(runtime.queryForObject("select count(*) from users", Integer.class))
                    .isZero();
            assertThat(
                            runtime.queryForObject(
                                    "select count(*) from public_directory_providers",
                                    Integer.class))
                    .isZero();
            assertThatThrownBy(() -> runtime.execute("delete from directory_locations"))
                    .isInstanceOf(org.springframework.dao.DataAccessException.class);
            assertThatThrownBy(
                            () ->
                                    runtime.execute(
                                            "update directory_providers set suppressed=false"))
                    .isInstanceOf(org.springframework.dao.DataAccessException.class);
            UUID user = UUID.randomUUID();
            runtime.update(
                    "insert into users(id,full_name,email,password_hash,role) values (?,'Runtime"
                            + " test',?,'test','patient')",
                    user,
                    user + "@example.com");
            runtime.update(
                    "insert into audit_events(id,actor_user_id,target_user_id,event_type,details)"
                            + " values (?,?,?,'TEST','{}')",
                    UUID.randomUUID(),
                    user,
                    user);
            assertThatThrownBy(() -> runtime.execute("create table forbidden(id integer)"))
                    .isInstanceOf(org.springframework.dao.DataAccessException.class);
            assertThatThrownBy(
                            () ->
                                    runtime.queryForObject(
                                            "select count(*) from flyway_schema_history",
                                            Integer.class))
                    .isInstanceOf(org.springframework.dao.DataAccessException.class);
            assertThatThrownBy(() -> runtime.execute("delete from audit_events"))
                    .isInstanceOf(org.springframework.dao.DataAccessException.class);
            // Foreign-key cleanup can erase a claimed account while direct catalog writes stay
            // denied.
            UUID claimedAccount = UUID.randomUUID(), provider = UUID.randomUUID();
            runtime.update(
                    "insert into users(id,full_name,email,password_hash,role) values(?,'Claimed"
                        + " test',?,'test','doctor')",
                    claimedAccount,
                    claimedAccount + "@example.com");
            var operator = new JdbcTemplate(owner);
            operator.update(
                    "insert into directory_providers(id,name,linked_doctor_user_id,claimed_at)"
                        + " values(?,'Claimed practice',?,now())",
                    provider,
                    claimedAccount);
            runtime.update("delete from users where id=?", claimedAccount);
            assertThat(
                            operator.queryForObject(
                                    "select linked_doctor_user_id is null and claimed_at is not"
                                        + " null from directory_providers where id=?",
                                    Boolean.class,
                                    provider))
                    .isTrue();
            Flyway.configure().dataSource(owner).load().migrate();
            assertThat(runtime.queryForObject("select count(*) from users", Integer.class))
                    .isEqualTo(1);
        } finally {
            if (created) admin.execute("drop database " + database + " with(force)");
            admin.execute("drop role if exists medication_runtime");
            admin.execute("drop role if exists medication_migrator");
        }
    }
}
