package dev.smart.medication.app.operations;

import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

@Component
@Profile("prod")
public class RuntimeDatabaseGuard implements ApplicationRunner {
    private final JdbcTemplate jdbc;

    public RuntimeDatabaseGuard(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public void run(ApplicationArguments args) {
        var role =
                jdbc.queryForMap(
                        """
                        select rolsuper,rolcreatedb,rolcreaterole,rolreplication,
                          has_schema_privilege(current_user,'public','CREATE') as schema_create,
                          has_table_privilege(current_user,'public.flyway_schema_history','INSERT,UPDATE,DELETE,TRUNCATE') as history_write,
                          has_table_privilege(current_user,'public.audit_events','UPDATE,DELETE,TRUNCATE') as audit_rewrite
                        from pg_roles where rolname=current_user
                        """);
        if (role.values().stream().anyMatch(Boolean.TRUE::equals))
            throw new IllegalStateException(
                    "The production database runtime role has excessive privileges");
    }
}
