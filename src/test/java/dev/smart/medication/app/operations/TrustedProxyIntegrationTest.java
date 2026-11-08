package dev.smart.medication.app.operations;

import static org.assertj.core.api.Assertions.*;

import dev.smart.medication.app.auth.security.RateLimits;
import dev.smart.medication.app.support.IsolatedPostgresDatabase;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.test.context.TestPropertySource;

import java.io.*;
import java.net.*;
import java.net.http.*;
import java.nio.charset.StandardCharsets;
import java.util.*;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@IsolatedPostgresDatabase
@TestPropertySource(
        properties = {
            "server.forward-headers-strategy=native",
            "server.tomcat.remoteip.internal-proxies=127[.]0[.]0[.]1",
            "app.security.rate-limit.enabled=true",
            "app.security.rate-limit.auth-budget=2"
        })
class TrustedProxyIntegrationTest {
    @LocalServerPort int port;
    @Autowired RateLimits limits;

    @Test
    void onlyTheConfiguredProxyCanSupplyClientAddressesForThrottling() throws Exception {
        try (var client = HttpClient.newHttpClient()) {
            try {
                assertThat(proxied(client, "203.0.113.10")).isEqualTo(202);
                assertThat(proxied(client, "203.0.113.10")).isEqualTo(202);
                assertThat(proxied(client, "203.0.113.11")).isEqualTo(202);
                assertThat(proxied(client, "203.0.113.10")).isEqualTo(429);
                assertThat(untrusted("203.0.113.12")).isEqualTo(202);
                assertThat(untrusted("203.0.113.13")).isEqualTo(202);
                assertThat(untrusted("203.0.113.14")).isEqualTo(429);
            } finally {
                for (String ip : List.of("203.0.113.10", "203.0.113.11", "127.0.0.2"))
                    limits.clear("auth-ip", ip);
            }
        }
    }

    private int proxied(HttpClient client, String ip) throws Exception {
        var request =
                HttpRequest.newBuilder(
                                URI.create("http://127.0.0.1:" + port + "/auth/forgot-password"))
                        .header("Content-Type", "application/json")
                        .header("X-Forwarded-For", ip)
                        .POST(
                                HttpRequest.BodyPublishers.ofString(
                                        "{\"email\":\"" + UUID.randomUUID() + "@example.com\"}"))
                        .build();
        return client.send(request, HttpResponse.BodyHandlers.discarding()).statusCode();
    }

    private int untrusted(String ip) throws Exception {
        byte[] body =
                ("{\"email\":\"" + UUID.randomUUID() + "@example.com\"}")
                        .getBytes(StandardCharsets.UTF_8);
        try (Socket socket = new Socket()) {
            socket.bind(new InetSocketAddress("127.0.0.2", 0));
            socket.connect(new InetSocketAddress("127.0.0.1", port));
            socket.setSoTimeout(5000);
            var output = socket.getOutputStream();
            output.write(
                    ("POST /auth/forgot-password HTTP/1.1\r\n"
                         + "Host: localhost\r\n"
                         + "Connection: close\r\n"
                         + "Content-Type: application/json\r\n"
                         + "X-Forwarded-For: "
                                    + ip
                                    + "\r\nContent-Length: "
                                    + body.length
                                    + "\r\n\r\n")
                            .getBytes(StandardCharsets.US_ASCII));
            output.write(body);
            output.flush();
            String status =
                    new BufferedReader(
                                    new InputStreamReader(
                                            socket.getInputStream(), StandardCharsets.US_ASCII))
                            .readLine();
            return Integer.parseInt(status.split(" ")[1]);
        }
    }
}
