package dev.smart.medication.app.operations;

import static org.assertj.core.api.Assertions.*;

import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

class OperatorNetworkBoundaryTest {
    @Test
    void publicClientsCannotReachOperatorRoutesEvenWithSpoofedForwardingHeaders() throws Exception {
        for (String path : new String[]{"/admin", "/admin/", "/admin/assets/app.js", "/api/admin/users",
                "/auth/admin-login", "/api/admin;ignored/users", "/actuator/metrics", "/actuator/info",
                "/v3/api-docs", "/swagger-ui.html"}) {
            var request = new MockHttpServletRequest("GET", path);
            request.setServletPath(path);
            request.setRemoteAddr("198.51.100.12");
            request.addHeader("X-Forwarded-For", "203.0.113.20");
            request.addHeader("Forwarded", "for=203.0.113.20");
            var response = new MockHttpServletResponse();
            var chain = new MockFilterChain();
            new OperatorNetworkBoundary("203.0.113.20/32").doFilter(request, response, chain);
            assertThat(response.getStatus()).as(path).isEqualTo(404);
            assertThat(chain.getRequest()).isNull();
        }
    }

    @Test
    void allowedNetworkStillPassesThroughNormalAuthentication() throws Exception {
        var request = new MockHttpServletRequest("GET", "/api/admin/users");
        request.setServletPath("/api/admin/users");
        request.setRemoteAddr("203.0.113.20");
        var chain = new MockFilterChain();
        new OperatorNetworkBoundary("203.0.113.20/32").doFilter(request, new MockHttpServletResponse(), chain);
        assertThat(chain.getRequest()).isNotNull();
    }

    @Test
    void emptyAllowlistFailsClosedAndPatientEndpointsRemainAvailable() throws Exception {
        var filter = new OperatorNetworkBoundary("");
        for (String path : new String[]{"/api/admin/users", "/api/patients/me", "/readyz", "/auth/login"}) {
            var request = new MockHttpServletRequest("GET", path);
            request.setServletPath(path);
            var response = new MockHttpServletResponse();
            var chain = new MockFilterChain();
            filter.doFilter(request, response, chain);
            assertThat(chain.getRequest() != null).as(path).isEqualTo(!path.startsWith("/api/admin"));
        }
    }

    @Test
    void catchAllAndHostnamesCannotBecomeOperatorNetworks() {
        for (String value : new String[]{"0.0.0.0/0", "0.0.0.0/00", "::/0", "localhost", "*"})
            assertThatThrownBy(() -> new OperatorNetworkBoundary(value)).isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void encodedOperatorPathsUseTheDecodedServletPath() throws Exception {
        var request = new MockHttpServletRequest("GET", "/ad%6din/");
        request.setServletPath("/admin/");
        var response = new MockHttpServletResponse();
        new OperatorNetworkBoundary("").doFilter(request, response, new MockFilterChain());
        assertThat(response.getStatus()).isEqualTo(404);
    }

    @Test
    void sourcePortsDoNotChangeTheIdentityUsedByIpRateLimits() throws Exception {
        for (String peer : new String[]{"203.0.113.20:12345", "203.0.113.20:54321", "203.0.113.20"}) {
            var request = new MockHttpServletRequest("POST", "/auth/login");
            request.setServletPath("/auth/login");
            request.setRemoteAddr(peer);
            var chain = new MockFilterChain();
            new OperatorNetworkBoundary("").doFilter(request, new MockHttpServletResponse(), chain);
            assertThat(chain.getRequest().getRemoteAddr()).isEqualTo("203.0.113.20");
        }
        var request = new MockHttpServletRequest("POST", "/auth/login");
        request.setRemoteAddr("[2001:db8::1]:443");
        var chain = new MockFilterChain();
        new OperatorNetworkBoundary("").doFilter(request, new MockHttpServletResponse(), chain);
        assertThat(chain.getRequest().getRemoteAddr()).isEqualTo("2001:db8::1");
    }
}
