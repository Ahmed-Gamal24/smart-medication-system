package dev.smart.medication.app.auth.session;

import dev.smart.medication.app.auth.dto.AuthResponse;
import dev.smart.medication.app.auth.security.CurrentUser;
import dev.smart.medication.app.user.entity.User;
import dev.smart.medication.app.user.repository.UserRepository;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Base64;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

@Service
public class SessionService {
    private final SessionStore sessions;
    private final UserRepository users;
    private final JwtEncoder encoder;
    private final CurrentUser current;
    private final Clock clock;
    private final Duration accessLifetime;
    private final Duration refreshLifetime;
    private final SecureRandom random = new SecureRandom();

    public SessionService(
            SessionStore sessions,
            UserRepository users,
            JwtEncoder encoder,
            CurrentUser current,
            Clock clock,
            @Value("${app.security.access-token-lifetime}") Duration accessLifetime,
            @Value("${app.security.refresh-token-lifetime}") Duration refreshLifetime) {
        if (accessLifetime.isNegative()
                || accessLifetime.isZero()
                || accessLifetime.compareTo(Duration.ofMinutes(15)) > 0
                || refreshLifetime.compareTo(accessLifetime) <= 0
                || refreshLifetime.compareTo(Duration.ofDays(30)) > 0) {
            throw new IllegalArgumentException(
                    "Access lifetime must be 1..15 minutes; refresh lifetime must be longer and at"
                            + " most 30 days");
        }
        this.sessions = sessions;
        this.users = users;
        this.encoder = encoder;
        this.current = current;
        this.clock = clock;
        this.accessLifetime = accessLifetime;
        this.refreshLifetime = refreshLifetime;
    }

    @Transactional
    public AuthResponse start(User user) {
        OffsetDateTime now = now();
        var session =
                new SessionStore.Session(
                        UUID.randomUUID(),
                        user.getId(),
                        user.getSecurityVersion(),
                        now,
                        now.plus(refreshLifetime),
                        null);
        String refresh = newSecret();
        sessions.create(session, hash(refresh));
        return response(user, session, refresh);
    }

    // Reuse revocation must commit even though the request ends in 401.
    @Transactional(noRollbackFor = BadCredentialsException.class)
    public AuthResponse refresh(String token) {
        String hash = hash(token);
        var credential = sessions.findRefresh(hash).orElseThrow(this::invalid);
        User user = users.findLockedById(credential.userId()).orElseThrow(this::invalid);
        var session = sessions.lock(credential.sessionId()).orElseThrow(this::invalid);
        var currentCredential = sessions.findRefresh(hash).orElseThrow(this::invalid);
        OffsetDateTime now = now();
        if (currentCredential.consumedAt() != null
                || session.revokedAt() != null
                || !session.expiresAt().isAfter(now)
                || !user.isActive()
                || session.securityVersion() != user.getSecurityVersion()) {
            sessions.revoke(session.id(), now);
            throw invalid();
        }
        sessions.consume(hash, now);
        String next = newSecret();
        sessions.addRefreshToken(session.id(), hash(next), now);
        return response(user, session, next);
    }

    @Transactional
    public void logout() {
        revoke(current.get().sessionId());
    }

    @Transactional
    public void revoke(UUID sessionId) {
        users.findLockedById(current.id()).orElseThrow(this::invalid);
        var session = sessions.lock(sessionId).orElseThrow(this::invalid);
        current.requireSelf(session.userId());
        sessions.revoke(session.id(), now());
    }

    @Transactional
    public void logoutAll() {
        User user = users.findLockedById(current.id()).orElseThrow(this::invalid);
        user.invalidateCredentials();
        sessions.revokeAll(user.getId());
    }

    public List<SessionStore.Session> activeSessions() {
        return sessions.activeFor(current.id());
    }

    private AuthResponse response(User user, SessionStore.Session session, String refresh) {
        Instant now = clock.instant();
        Instant expiry = now.plus(accessLifetime);
        if (expiry.isAfter(session.expiresAt().toInstant()))
            expiry = session.expiresAt().toInstant();
        JwtClaimsSet claims =
                JwtClaimsSet.builder()
                        .issuer("smart-medication-app")
                        .subject(user.getEmail())
                        .issuedAt(now)
                        .expiresAt(expiry)
                        .id(UUID.randomUUID().toString())
                        .claim("userId", user.getId().toString())
                        .claim("sid", session.id().toString())
                        .claim("ver", user.getSecurityVersion())
                        .claim("roles", List.of(user.getRole().toUpperCase(Locale.ROOT)))
                        .build();
        String access =
                encoder.encode(
                                JwtEncoderParameters.from(
                                        JwsHeader.with(MacAlgorithm.HS256).type("JWT").build(),
                                        claims))
                        .getTokenValue();
        return new AuthResponse(
                access,
                Duration.between(now, expiry).toSeconds(),
                user.getId(),
                user.getRole(),
                refresh,
                Math.max(0, Duration.between(now, session.expiresAt().toInstant()).toSeconds()),
                user.isEmailVerified());
    }

    private String newSecret() {
        byte[] bytes = new byte[32];
        random.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    public static String hash(String token) {
        try {
            return HexFormat.of()
                    .formatHex(
                            MessageDigest.getInstance("SHA-256")
                                    .digest(token.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("SHA-256 is unavailable", ex);
        }
    }

    private OffsetDateTime now() {
        return OffsetDateTime.ofInstant(clock.instant(), ZoneOffset.UTC);
    }

    private BadCredentialsException invalid() {
        return new BadCredentialsException("Invalid or expired session");
    }
}
