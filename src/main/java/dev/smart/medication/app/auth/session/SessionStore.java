package dev.smart.medication.app.auth.session;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Repository;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public class SessionStore {
    public record Session(
            UUID id,
            UUID userId,
            long securityVersion,
            OffsetDateTime createdAt,
            OffsetDateTime expiresAt,
            OffsetDateTime revokedAt) {}

    public record RefreshCredential(UUID sessionId, UUID userId, OffsetDateTime consumedAt) {}

    private static final RowMapper<Session> SESSION =
            (row, number) ->
                    new Session(
                            row.getObject("id", UUID.class),
                            row.getObject("user_id", UUID.class),
                            row.getLong("security_version"),
                            row.getObject("created_at", OffsetDateTime.class),
                            row.getObject("expires_at", OffsetDateTime.class),
                            row.getObject("revoked_at", OffsetDateTime.class));
    private final JdbcTemplate jdbc;

    public SessionStore(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public void create(Session session, String tokenHash) {
        jdbc.update(
                """
                insert into auth_sessions(id, user_id, security_version, created_at, expires_at)
                values (?, ?, ?, ?, ?)
                """,
                session.id(),
                session.userId(),
                session.securityVersion(),
                session.createdAt(),
                session.expiresAt());
        addRefreshToken(session.id(), tokenHash, session.createdAt());
    }

    public Optional<Session> find(UUID id) {
        return jdbc.query("select * from auth_sessions where id = ?", SESSION, id).stream()
                .findFirst();
    }

    public Optional<Session> lock(UUID id) {
        return jdbc
                .query("select * from auth_sessions where id = ? for update", SESSION, id)
                .stream()
                .findFirst();
    }

    public Optional<RefreshCredential> findRefresh(String tokenHash) {
        return jdbc
                .query(
                        """
                        select r.session_id, s.user_id, r.consumed_at
                        from refresh_tokens r join auth_sessions s on s.id = r.session_id
                        where r.token_hash = ?
                        """,
                        (row, number) ->
                                new RefreshCredential(
                                        row.getObject("session_id", UUID.class),
                                        row.getObject("user_id", UUID.class),
                                        row.getObject("consumed_at", OffsetDateTime.class)),
                        tokenHash)
                .stream()
                .findFirst();
    }

    public void consume(String tokenHash, OffsetDateTime now) {
        jdbc.update(
                "update refresh_tokens set consumed_at = ? where token_hash = ?", now, tokenHash);
    }

    public void addRefreshToken(UUID sessionId, String tokenHash, OffsetDateTime now) {
        jdbc.update(
                "insert into refresh_tokens(token_hash, session_id, issued_at) values (?, ?, ?)",
                tokenHash,
                sessionId,
                now);
    }

    public void revoke(UUID sessionId, OffsetDateTime now) {
        jdbc.update(
                "update auth_sessions set revoked_at = coalesce(revoked_at, ?) where id = ?",
                now,
                sessionId);
    }

    public void revokeAll(UUID userId) {
        jdbc.update(
                "update auth_sessions set revoked_at = now() where user_id = ? and revoked_at is"
                        + " null",
                userId);
    }

    public List<Session> activeFor(UUID userId) {
        return jdbc.query(
                """
                select * from auth_sessions where user_id = ? and revoked_at is null and expires_at > now()
                order by created_at desc
                """,
                SESSION,
                userId);
    }
}
