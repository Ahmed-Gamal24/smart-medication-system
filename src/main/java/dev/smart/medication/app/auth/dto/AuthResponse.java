package dev.smart.medication.app.auth.dto;

import java.util.UUID;

public class AuthResponse {

    private final String accessToken;
    private final String tokenType = "Bearer";
    private final long expiresIn;
    private final UUID userId;
    private final String role;
    private final String refreshToken;
    private final long refreshExpiresIn;
    private final boolean emailVerified;

    public AuthResponse(
            String accessToken,
            long expiresIn,
            UUID userId,
            String role,
            String refreshToken,
            long refreshExpiresIn,
            boolean emailVerified) {
        this.accessToken = accessToken;
        this.expiresIn = expiresIn;
        this.userId = userId;
        this.role = role;
        this.refreshToken = refreshToken;
        this.refreshExpiresIn = refreshExpiresIn;
        this.emailVerified = emailVerified;
    }

    public String getAccessToken() {
        return accessToken;
    }

    public String getTokenType() {
        return tokenType;
    }

    public long getExpiresIn() {
        return expiresIn;
    }

    public UUID getUserId() {
        return userId;
    }

    public String getRole() {
        return role;
    }

    public String getRefreshToken() {
        return refreshToken;
    }

    public long getRefreshExpiresIn() {
        return refreshExpiresIn;
    }

    public boolean isEmailVerified() {
        return emailVerified;
    }
}
