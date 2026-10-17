package dev.smart.medication.app.auth.security;

public class RateLimitExceeded extends RuntimeException {
    private final long retryAfter;

    public RateLimitExceeded(long retryAfter) {
        super("Too many requests. Try again later.");
        this.retryAfter = Math.max(1, retryAfter);
    }

    public long retryAfter() {
        return retryAfter;
    }
}
