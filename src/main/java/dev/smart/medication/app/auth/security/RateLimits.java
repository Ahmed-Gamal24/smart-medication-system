package dev.smart.medication.app.auth.security;

import com.zaxxer.hikari.HikariConfig;
import com.zaxxer.hikari.HikariDataSource;

import dev.smart.medication.app.common.SecretCipher;

import jakarta.annotation.PreDestroy;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.sql.SQLException;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.util.Locale;

/**
 * Independent auto-commit counters survive rejected logins without nesting transactions in the main
 * pool.
 */
@Service
public class RateLimits {
    private final HikariDataSource pool;
    private final SecretCipher cipher;

    public RateLimits(
            SecretCipher cipher,
            @Value("${spring.datasource.url}") String url,
            @Value("${spring.datasource.username}") String username,
            @Value("${spring.datasource.password}") String password) {
        this.cipher = cipher;
        HikariConfig config = new HikariConfig();
        config.setJdbcUrl(url);
        config.setUsername(username);
        config.setPassword(password);
        config.setPoolName("authentication-counters");
        config.setMaximumPoolSize(4);
        config.setMinimumIdle(0);
        config.setConnectionTimeout(5000);
        config.setInitializationFailTimeout(-1);
        config.setAutoCommit(true);
        pool = new HikariDataSource(config);
    }

    public void consume(String scope, String identity, int budget, Duration window) {
        if (budget < 1 || window.isNegative() || window.isZero())
            throw new IllegalArgumentException("Invalid rate budget");
        try (var connection = pool.getConnection();
                var statement =
                        connection.prepareStatement(
                                """
                                insert into request_rate_limits(bucket_hash,window_started_at,attempts) values(?,now(),1)
                                on conflict(bucket_hash) do update set
                                  attempts=case when request_rate_limits.window_started_at<=now()-(?*interval '1 second') then 1 else request_rate_limits.attempts+1 end,
                                  window_started_at=case when request_rate_limits.window_started_at<=now()-(?*interval '1 second') then now() else request_rate_limits.window_started_at end
                                returning attempts,window_started_at
                                """)) {
            statement.setString(1, key(scope, identity));
            statement.setLong(2, window.toSeconds());
            statement.setLong(3, window.toSeconds());
            try (var row = statement.executeQuery()) {
                if (!row.next()) throw new IllegalStateException("Counter update returned no row");
                if (row.getInt("attempts") > budget) {
                    long retry =
                            Duration.between(
                                                    OffsetDateTime.now(),
                                                    row.getObject(
                                                                    "window_started_at",
                                                                    OffsetDateTime.class)
                                                            .plus(window))
                                            .toSeconds()
                                    + 1;
                    throw new RateLimitExceeded(retry);
                }
            }
        } catch (SQLException ex) {
            throw new IllegalStateException("Authentication counters are unavailable", ex);
        }
    }

    public void clear(String scope, String identity) {
        try (var connection = pool.getConnection();
                var statement =
                        connection.prepareStatement(
                                "delete from request_rate_limits where bucket_hash=?")) {
            statement.setString(1, key(scope, identity));
            statement.executeUpdate();
        } catch (SQLException ex) {
            throw new IllegalStateException("Authentication counters are unavailable", ex);
        }
    }

    private String key(String scope, String identity) {
        return cipher.bucketHash(
                "rate-limit:" + scope + ":" + identity.trim().toLowerCase(Locale.ROOT));
    }

    @PreDestroy
    public void close() {
        pool.close();
    }
}
