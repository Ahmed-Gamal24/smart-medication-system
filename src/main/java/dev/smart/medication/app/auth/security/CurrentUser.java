package dev.smart.medication.app.auth.security;

import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.AuthenticationCredentialsNotFoundException;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;

import java.util.Objects;
import java.util.UUID;

@Component
public class CurrentUser {
    public ApiPrincipal get() {
        var authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null
                || !authentication.isAuthenticated()
                || !(authentication.getPrincipal() instanceof ApiPrincipal principal)) {
            throw new AuthenticationCredentialsNotFoundException("Authentication required");
        }
        return principal;
    }

    public UUID id() {
        return get().id();
    }

    public boolean hasRole(String role) {
        return role.equals(get().role());
    }

    public void requireSelf(UUID userId) {
        require(Objects.equals(id(), userId));
    }

    public void requireRole(String role) {
        require(hasRole(role));
    }

    public void requireVerifiedEmail() {
        if (!get().emailVerified()) {
            throw new AccessDeniedException("Verify your email before performing this operation");
        }
    }

    public static void require(boolean allowed) {
        if (!allowed) {
            throw new AccessDeniedException("You do not have permission to access this resource");
        }
    }
}
