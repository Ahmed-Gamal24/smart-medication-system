package dev.smart.medication.app.auth.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.time.Duration;

@Component
public class AuthenticationRateLimitFilter extends OncePerRequestFilter {
    private final RateLimits limits;
    private final boolean enabled;
    private final int budget;

    public AuthenticationRateLimitFilter(
            RateLimits limits,
            @Value("${app.security.rate-limit.enabled:true}") boolean enabled,
            @Value("${app.security.rate-limit.auth-budget:250}") int budget) {
        this.limits = limits;
        this.enabled = enabled;
        this.budget = budget;
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        return !enabled
                || !"POST".equals(request.getMethod())
                || !request.getServletPath().startsWith("/auth/");
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        try {
            // Never trust a client supplied forwarding header. Configure trusted proxies at
            // deployment.
            limits.consume("auth-ip", request.getRemoteAddr(), budget, Duration.ofMinutes(5));
        } catch (RateLimitExceeded ex) {
            response.setStatus(429);
            response.setHeader("Retry-After", Long.toString(ex.retryAfter()));
            response.setHeader("Cache-Control", "no-store");
            response.setContentType("application/problem+json");
            response.getWriter()
                    .write(
                            "{\"type\":\"about:blank\",\"title\":\"Too Many"
                                + " Requests\",\"status\":429,\"detail\":\"Too many requests. Try"
                                + " again later.\"}");
            return;
        }
        chain.doFilter(request, response);
    }
}
