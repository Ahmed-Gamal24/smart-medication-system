package dev.smart.medication.app.auth.limits;

import static org.assertj.core.api.Assertions.*;

import dev.smart.medication.app.auth.security.RateLimits;
import dev.smart.medication.app.support.IsolatedPostgresDatabase;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.core.env.Environment;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.TestPropertySource;

import tools.jackson.databind.json.JsonMapper;

import java.net.URI;
import java.net.http.*;
import java.time.Duration;
import java.util.*;
import java.util.concurrent.*;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@IsolatedPostgresDatabase
@TestPropertySource(properties = "app.security.rate-limit.enabled=true")
class RateLimitedAuthenticationIntegrationTest {
    @LocalServerPort int port;
    @Autowired JdbcTemplate jdbc;
    @Autowired JsonMapper json;
    @Autowired PasswordEncoder passwords;
    @Autowired RateLimits limits;
    @Autowired Environment environment;
    List<UUID> users = new ArrayList<>();
    List<String> emails = new ArrayList<>();
    HttpClient client = HttpClient.newHttpClient();

    @AfterEach
    void cleanup() {
        for (UUID id : users) jdbc.update("delete from users where id=?", id);
        for (String email : emails) {
            limits.clear("login-email", email);
            limits.clear("email-hour", email);
            limits.clear("email-day", email);
        }
        limits.clear("auth-ip", "127.0.0.1");
    }

    @Test
    void failedCredentialBudgetReturns429AndSurvivesAuthenticationRollback() throws Exception {
        assertThat(environment.getProperty("app.security.rate-limit.enabled", Boolean.class))
                .isTrue();
        String email = account(passwords.encode("TestPassword123"));
        for (int i = 0; i < 10; i++)
            assertThat(login(email, "incorrect").statusCode()).isEqualTo(401);
        var throttled = login(email, "incorrect");
        assertThat(throttled.statusCode()).isEqualTo(429);
        assertThat(Long.parseLong(throttled.headers().firstValue("Retry-After").orElseThrow()))
                .isPositive();
    }

    @Test
    void concurrentLoginsDoNotExhaustTheMainConnectionPoolThroughNestedCounterTransactions()
            throws Exception {
        assertThat(environment.getProperty("app.security.rate-limit.enabled", Boolean.class))
                .isTrue();
        String hash = passwords.encode("TestPassword123");
        List<String> targets = new ArrayList<>();
        for (int i = 0; i < 12; i++) targets.add(account(hash));
        CountDownLatch start = new CountDownLatch(1);
        try (var pool = Executors.newVirtualThreadPerTaskExecutor()) {
            List<Future<Integer>> requests = new ArrayList<>();
            for (String email : targets)
                requests.add(
                        pool.submit(
                                () -> {
                                    start.await();
                                    return login(email, "TestPassword123").statusCode();
                                }));
            start.countDown();
            for (var request : requests)
                assertThat(request.get(20, TimeUnit.SECONDS)).isEqualTo(200);
        }
    }

    private String account(String hash) {
        UUID id = UUID.randomUUID();
        String email = "rate-limit-" + id + "@example.com";
        users.add(id);
        emails.add(email);
        jdbc.update(
                "insert into users(id,full_name,email,password_hash,role) values(?,'Rate Limit"
                        + " Test',?,?,'patient')",
                id,
                email,
                hash);
        return email;
    }

    private HttpResponse<String> login(String email, String password) throws Exception {
        var request =
                HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + "/auth/login"))
                        .timeout(Duration.ofSeconds(20))
                        .header("Content-Type", "application/json")
                        .POST(
                                HttpRequest.BodyPublishers.ofString(
                                        json.writeValueAsString(
                                                Map.of("email", email, "password", password))))
                        .build();
        return client.send(request, HttpResponse.BodyHandlers.ofString());
    }
}
