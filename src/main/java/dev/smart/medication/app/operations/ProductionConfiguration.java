package dev.smart.medication.app.operations;

import org.springframework.beans.factory.InitializingBean;
import org.springframework.context.annotation.Profile;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Component;

import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.Base64;

/** Fails closed when a production profile still contains development settings. */
@Component
@Profile("prod")
public class ProductionConfiguration implements InitializingBean {
    private final Environment env;

    public ProductionConfiguration(Environment env) {
        this.env = env;
    }

    @Override
    public void afterPropertiesSet() {
        String jwt = required("app.security.jwt.secret");
        require(
                jwt.getBytes(StandardCharsets.UTF_8).length >= 48
                        && !jwt.toLowerCase().contains("development")
                        && !jwt.toLowerCase().contains("change-before"),
                "Use a separate random JWT_SECRET of at least 48 bytes");
        byte[] key = Base64.getDecoder().decode(required("app.security.data-key"));
        require(
                key.length == 32 && !java.util.Arrays.equals(key, new byte[32]),
                "Set a random DATA_ENCRYPTION_KEY");
        String previous = env.getProperty("app.security.previous-data-keys", "");
        if (!previous.isBlank())
            for (String encoded : previous.split(",", -1)) {
                byte[] retained = Base64.getDecoder().decode(encoded.trim());
                require(
                        retained.length == 32 && !java.util.Arrays.equals(retained, new byte[32]),
                        "Use valid retained production encryption keys");
            }
        URI url = URI.create(required("app.public-url"));
        require(
                "https".equals(url.getScheme())
                        && url.getHost() != null
                        && url.getUserInfo() == null
                        && url.getQuery() == null
                        && url.getFragment() == null
                        && (url.getPath().isEmpty() || "/".equals(url.getPath()))
                        && !java.util.Set.of("localhost", "127.0.0.1", "::1")
                                .contains(url.getHost()),
                "PUBLIC_APP_URL must be the public HTTPS origin");
        if (env.getProperty("app.push.enabled", Boolean.class, false)) {
            require(
                    required("app.push.access-token").length() >= 20,
                    "Set an Expo enhanced push-security access token");
            require(
                    "https://exp.host/--/api/v2/push/send"
                            .equals(
                                    env.getProperty(
                                            "app.push.send-url",
                                            "https://exp.host/--/api/v2/push/send")),
                    "Use the production Expo push endpoint");
            require(
                    "https://exp.host/--/api/v2/push/getReceipts"
                            .equals(
                                    env.getProperty(
                                            "app.push.receipts-url",
                                            "https://exp.host/--/api/v2/push/getReceipts")),
                    "Use the production Expo receipt endpoint");
        }
        require(
                "native".equals(env.getProperty("server.forward-headers-strategy")),
                "Configure the trusted production proxy");
        String proxy = required("server.tomcat.remoteip.internal-proxies");
        require(
                !proxy.equals(".*") && !proxy.equals(".+"),
                "Do not trust arbitrary forwarding proxies");
        String runtime = required("spring.datasource.username");
        require(
                !"postgres".equalsIgnoreCase(runtime),
                "Use a database runtime role without schema ownership");
        String migrator = required("spring.flyway.user");
        require(!runtime.equals(migrator), "Use separate migration and runtime database roles");
        require(
                required("spring.datasource.password").length() >= 16,
                "Set a strong database runtime password");
        require(
                required("spring.flyway.password").length() >= 16,
                "Set a strong database migration password");
        require(
                "validate".equals(env.getProperty("spring.jpa.hibernate.ddl-auto")),
                "Production Hibernate must validate the schema");
        require(
                !env.getProperty("spring.flyway.baseline-on-migrate", Boolean.class, false),
                "Disable automatic database baselining");
        require(
                env.getProperty("spring.flyway.clean-disabled", Boolean.class, true),
                "Disable Flyway clean");
        require(
                env.getProperty("app.security.rate-limit.enabled", Boolean.class, true),
                "Enable authentication rate limiting");
        require(
                env.getProperty("app.jobs.enabled", Boolean.class, true),
                "Enable durable delivery and scheduling workers");
        require(
                !env.getProperty("springdoc.api-docs.enabled", Boolean.class, true),
                "Disable public API documentation in production");
        require(
                env.getProperty("spring.mail.properties.mail.smtp.auth", Boolean.class, false),
                "Use authenticated production SMTP");
        require(
                env.getProperty(
                                "spring.mail.properties.mail.smtp.starttls.required",
                                Boolean.class,
                                false)
                        || env.getProperty(
                                "spring.mail.properties.mail.smtp.ssl.enable",
                                Boolean.class,
                                false),
                "Require encrypted SMTP delivery");
        require(
                env.getProperty(
                        "spring.mail.properties.mail.smtp.ssl.checkserveridentity",
                        Boolean.class,
                        false),
                "Verify the SMTP server certificate hostname");
        require(
                !required("app.email.from").endsWith(".local"),
                "Configure a verified sender address");
    }

    private String required(String key) {
        String value = env.getProperty(key);
        require(value != null && !value.isBlank(), "Missing production property: " + key);
        return value;
    }

    private void require(boolean valid, String message) {
        if (!valid) throw new IllegalStateException(message);
    }
}
