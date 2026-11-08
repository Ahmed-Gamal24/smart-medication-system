package dev.smart.medication.app.auth.security;

import dev.smart.medication.app.auth.session.SessionStore;
import dev.smart.medication.app.user.entity.User;
import dev.smart.medication.app.user.repository.UserRepository;

import org.springframework.core.convert.converter.Converter;
import org.springframework.security.authentication.AbstractAuthenticationToken;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.core.OAuth2AuthenticationException;
import org.springframework.security.oauth2.core.OAuth2Error;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Component;

import java.time.Clock;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

@Component
public class LiveUserJwtAuthenticationConverter
        implements Converter<Jwt, AbstractAuthenticationToken> {
    private final UserRepository users;
    private final SessionStore sessions;
    private final Clock clock;

    public LiveUserJwtAuthenticationConverter(
            UserRepository users, SessionStore sessions, Clock clock) {
        this.users = users;
        this.sessions = sessions;
        this.clock = clock;
    }

    @Override
    public AbstractAuthenticationToken convert(Jwt jwt) {
        try {
            UUID id = UUID.fromString(jwt.getClaimAsString("userId"));
            User user = users.findById(id).filter(User::isActive).orElseThrow(this::invalidToken);
            UUID sessionId = UUID.fromString(jwt.getClaimAsString("sid"));
            var session = sessions.find(sessionId).orElseThrow(this::invalidToken);
            Number version = jwt.getClaim("ver");
            if (!id.equals(session.userId())
                    || session.revokedAt() != null
                    || !session.expiresAt().toInstant().isAfter(clock.instant())
                    || session.securityVersion() != user.getSecurityVersion()
                    || version == null
                    || version.longValue() != user.getSecurityVersion()) {
                throw invalidToken();
            }
            List<String> roles = jwt.getClaimAsStringList("roles");
            if (!List.of("patient", "caregiver", "doctor_pending", "doctor", "admin")
                            .contains(user.getRole())
                    || !user.getEmail().equals(jwt.getSubject())
                    || !List.of(user.getRole().toUpperCase(Locale.ROOT)).equals(roles)) {
                throw invalidToken();
            }
            var principal =
                    new ApiPrincipal(
                            user.getId(),
                            user.getRole(),
                            user.getEmail(),
                            sessionId,
                            user.isEmailVerified());
            return new UsernamePasswordAuthenticationToken(
                    principal,
                    null,
                    List.of(
                            new SimpleGrantedAuthority(
                                    "ROLE_" + user.getRole().toUpperCase(Locale.ROOT))));
        } catch (IllegalArgumentException | NullPointerException | ClassCastException ex) {
            throw invalidToken();
        }
    }

    private OAuth2AuthenticationException invalidToken() {
        return new OAuth2AuthenticationException(
                new OAuth2Error("invalid_token"), "The account or access token is no longer valid");
    }
}
