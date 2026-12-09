package dev.smart.medication.app.operations;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpServletRequestWrapper;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Profile;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.security.web.util.matcher.IpAddressMatcher;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.Arrays;
import java.util.List;

/** Replaces the host proxy's private operator routes on managed hosting. */
@Component
@Profile("azure")
@Order(Ordered.HIGHEST_PRECEDENCE + 5)
public class OperatorNetworkBoundary extends OncePerRequestFilter {
    private final List<IpAddressMatcher> allowed;

    public OperatorNetworkBoundary(@Value("${app.operations.allowed-networks:}") String networks) {
        allowed = Arrays.stream(networks.split(","))
                .map(String::trim)
                .filter(value -> !value.isEmpty())
                .map(value -> {
                    if (!value.matches("[0-9a-fA-F:./]+") || value.matches(".*/0+"))
                        throw new IllegalArgumentException("Use explicit operator IP addresses or private CIDRs");
                    return new IpAddressMatcher(value);
                })
                .toList();
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response,
            FilterChain chain) throws ServletException, IOException {
        // App Service appends source ports to forwarded addresses. Normalize the peer
        // already selected by Tomcat, so reconnecting cannot reset an IP rate-limit bucket.
        // Never select an address from client-supplied forwarding headers here.
        String resolved = addressWithoutPort(request.getRemoteAddr());
        HttpServletRequest client = new HttpServletRequestWrapper(request) {
            @Override public String getRemoteAddr() { return resolved; }
            @Override public String getRemoteHost() { return resolved; }
        };
        // The servlet container has decoded and normalized this path before dispatch.
        String path = request.getServletPath();
        if (request.getPathInfo() != null) path += request.getPathInfo();
        if (operatorRoute(path) && allowed.stream().noneMatch(matcher -> matches(matcher, client))) {
            response.setStatus(404);
            response.setHeader("Cache-Control", "no-store");
            return;
        }
        chain.doFilter(client, response);
    }

    private boolean matches(IpAddressMatcher matcher, HttpServletRequest request) {
        try { return matcher.matches(request); }
        catch (IllegalArgumentException invalidAddress) { return false; }
    }

    private String addressWithoutPort(String address) {
        if (address.matches("[0-9]{1,3}(?:[.][0-9]{1,3}){3}:[0-9]{1,5}"))
            return address.substring(0, address.lastIndexOf(':'));
        if (address.matches("\\[[0-9a-fA-F:.]+\\](?::[0-9]{1,5})?"))
            return address.substring(1, address.indexOf(']'));
        return address;
    }

    private boolean operatorRoute(String path) {
        return segment(path, "/admin") || segment(path, "/api/admin")
                || segment(path, "/auth/admin-login") || segment(path, "/actuator/info")
                || segment(path, "/actuator/metrics") || segment(path, "/v3/api-docs")
                || segment(path, "/swagger-ui") || segment(path, "/swagger-ui.html");
    }

    private boolean segment(String path, String root) {
        return path.equals(root) || path.startsWith(root + "/") || path.startsWith(root + ";");
    }
}
