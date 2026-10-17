package dev.smart.medication.app.operations;

import static org.assertj.core.api.Assertions.*;

import org.junit.jupiter.api.Test;
import org.springframework.mock.env.MockEnvironment;

class ProductionConfigurationTest {
    private MockEnvironment valid() {
        return new MockEnvironment()
                .withProperty(
                        "app.security.jwt.secret",
                        "Y6f6AgJbltFcx9kB9d2mMxO7FtP6LqkDXd3roexFB8RdbNv9OFd9gfYxHMV4LAwW")
                .withProperty(
                        "app.security.data-key", "NVuZh0P3HPO1Zhlf2N9awC+XHPMg0uNGt0lZNEtQRjY=")
                .withProperty("server.forward-headers-strategy", "native")
                .withProperty("server.tomcat.remoteip.internal-proxies", "127\\.0\\.0\\.1")
                .withProperty("app.public-url", "https://medication.example.com")
                .withProperty("spring.datasource.username", "medication_runtime")
                .withProperty("spring.datasource.password", "test-runtime-password-only")
                .withProperty("spring.flyway.user", "medication_migrator")
                .withProperty("spring.flyway.password", "test-migrator-password-only")
                .withProperty("spring.jpa.hibernate.ddl-auto", "validate")
                .withProperty("springdoc.api-docs.enabled", "false")
                .withProperty("spring.mail.properties.mail.smtp.auth", "true")
                .withProperty("spring.mail.properties.mail.smtp.starttls.required", "true")
                .withProperty("spring.mail.properties.mail.smtp.ssl.checkserveridentity", "true")
                .withProperty("app.email.from", "accounts@medication.example.com");
    }

    @Test
    void completeProductionConfigurationPasses() {
        assertThatCode(() -> new ProductionConfiguration(valid()).afterPropertiesSet())
                .doesNotThrowAnyException();
    }

    @Test
    void developmentSecretsAndUnencryptedDeliveryFailClosed() {
        for (var override :
                java.util.Map.of(
                                "app.security.data-key",
                                        "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=",
                                "app.security.jwt.secret",
                                        "local-development-key-change-before-deploy-2026",
                                "app.public-url", "http://localhost:8080",
                                "spring.datasource.username", "postgres",
                                "spring.flyway.user", "medication_runtime",
                                "spring.jpa.hibernate.ddl-auto", "update",
                                "spring.mail.properties.mail.smtp.starttls.required", "false",
                                "springdoc.api-docs.enabled", "true",
                                "spring.mail.properties.mail.smtp.ssl.checkserveridentity", "false")
                        .entrySet()) {
            assertThatThrownBy(
                            () ->
                                    new ProductionConfiguration(
                                                    valid().withProperty(
                                                                    override.getKey(),
                                                                    override.getValue()))
                                            .afterPropertiesSet())
                    .as(override.getKey())
                    .isInstanceOf(IllegalStateException.class);
        }
    }
}
