package dev.smart.medication.app.hardware;

import dev.smart.medication.app.auth.security.RateLimitExceeded;
import dev.smart.medication.app.auth.security.RateLimits;

import jakarta.servlet.*;
import jakarta.servlet.http.*;

import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.time.Duration;
import java.util.List;

public class HardwareAuthenticationFilter extends OncePerRequestFilter {
    private final HardwareRegistry registry;
    private final RateLimits limits;

    public HardwareAuthenticationFilter(HardwareRegistry registry, RateLimits limits) {
        this.registry = registry;
        this.limits = limits;
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws IOException, ServletException {
        try {
            limits.consume("hardware-ip", request.getRemoteAddr(), 3000, Duration.ofMinutes(5));
            String header = request.getHeader("Authorization");
            if (header == null || !header.matches("Bearer box_[A-Za-z0-9_-]{43}")) {
                unauthorized(response);
                return;
            }
            var principal = registry.authenticate(header.substring(7));
            if (principal.isEmpty()) {
                unauthorized(response);
                return;
            }
            limits.consume(
                    "hardware-asset",
                    principal.get().assetId().toString(),
                    300,
                    Duration.ofMinutes(1));
            var context = SecurityContextHolder.createEmptyContext();
            context.setAuthentication(
                    UsernamePasswordAuthenticationToken.authenticated(
                            principal.get(),
                            null,
                            List.of(new SimpleGrantedAuthority("ROLE_DEVICE"))));
            SecurityContextHolder.setContext(context);
        } catch (RateLimitExceeded ex) {
            response.setStatus(429);
            response.setHeader("Retry-After", Long.toString(ex.retryAfter()));
            response.setContentType("application/problem+json");
            response.getWriter().write("{\"status\":429,\"title\":\"Too Many Requests\"}");
            return;
        }
        chain.doFilter(request, response);
    }

    private void unauthorized(HttpServletResponse response) throws IOException {
        response.setStatus(401);
        response.setHeader("WWW-Authenticate", "Bearer");
        response.setContentType("application/problem+json");
        response.getWriter()
                .write(
                        "{\"status\":401,\"title\":\"Unauthorized\",\"detail\":\"A valid"
                            + " provisioned device credential is required\"}");
    }
}
