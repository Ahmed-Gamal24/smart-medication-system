package dev.smart.medication.app.operations;

import static org.assertj.core.api.Assertions.*;

import dev.smart.medication.app.support.IsolatedPostgresDatabase;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import java.net.URI;
import java.net.http.*;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@IsolatedPostgresDatabase
@ActiveProfiles({"test", "azure"})
@TestPropertySource(properties = {
    "app.operations.allowed-networks=203.0.113.20/32",
    "server.forward-headers-strategy=native",
    "server.tomcat.remoteip.internal-proxies=127[.]0[.]0[.]1"
})
class AzureOperatorBoundaryIntegrationTest {
    @LocalServerPort int port;

    @Test
    void managedProxyCannotTurnAnInjectedOperatorAddressIntoPrivateAccess() throws Exception {
        try (var client = HttpClient.newBuilder().followRedirects(HttpClient.Redirect.NORMAL).build()) {
            for (String path : new String[]{"/admin/", "/ad%6din/", "/api/admin/users", "/actuator/metrics"}) {
                assertThat(get(client, path, "203.0.113.20, 198.51.100.12")).as(path).isEqualTo(404);
            }
            assertThat(get(client, "/admin/", "198.51.100.12")).isEqualTo(404);
            assertThat(get(client, "/admin/", "203.0.113.20")).isEqualTo(200);
            assertThat(get(client, "/api/admin/users", "203.0.113.20")).isIn(401, 403);
            assertThat(get(client, "/admin/", "203.0.113.20:12345")).isEqualTo(200);
            assertThat(get(client, "/admin/", "203.0.113.20, 198.51.100.12:54321")).isEqualTo(404);
            assertThat(get(client, "/readyz", "198.51.100.12")).isEqualTo(200);
        }
    }

    private int get(HttpClient client, String path, String chain) throws Exception {
        var request = HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + path))
                .header("X-Forwarded-For", chain).GET().build();
        return client.send(request, HttpResponse.BodyHandlers.discarding()).statusCode();
    }
}
