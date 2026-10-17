package dev.smart.medication.app.auth.security;

import java.security.Principal;
import java.util.UUID;

public record ApiPrincipal(
        UUID id, String role, String email, UUID sessionId, boolean emailVerified)
        implements Principal {
    @Override
    public String getName() {
        return id.toString();
    }
}
