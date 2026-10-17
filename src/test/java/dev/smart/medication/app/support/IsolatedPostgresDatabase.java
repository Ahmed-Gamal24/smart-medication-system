package dev.smart.medication.app.support;

import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;

import java.lang.annotation.ElementType;
import java.lang.annotation.Inherited;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/** Test properties take precedence over normal datasource environment variables. */
@Target(ElementType.TYPE)
@Retention(RetentionPolicy.RUNTIME)
@Inherited
@ActiveProfiles("test")
@TestPropertySource(
        properties = {
            "app.jobs.enabled=false",
            "app.security.data-key=AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=",
            "app.security.previous-data-keys=",
            "app.security.key-rewrap-enabled=false",
            "app.push.enabled=false",
            "management.health.mail.enabled=false",
            "app.security.rate-limit.enabled=false",
            "app.bootstrap-admin.email=",
            "app.bootstrap-admin.password=",
            "spring.datasource.url=${TEST_DATABASE_URL:jdbc:postgresql://127.0.0.1:15436/smart_medication_test}",
            "spring.datasource.username=${TEST_DB_USERNAME:postgres}",
            "spring.datasource.password=${TEST_DB_PASSWORD:smart-medication-test-password}",
            "spring.flyway.url=${spring.datasource.url}",
            "spring.flyway.user=${spring.datasource.username}",
            "spring.flyway.password=${spring.datasource.password}"
        })
public @interface IsolatedPostgresDatabase {}
