package dev.smart.medication.app.auth;

import static org.assertj.core.api.Assertions.assertThat;

import dev.smart.medication.app.auth.dto.AuthResponse;
import dev.smart.medication.app.auth.dto.LoginRequest;
import dev.smart.medication.app.auth.service.AuthService;
import dev.smart.medication.app.support.IsolatedPostgresDatabase;
import dev.smart.medication.app.user.dto.CreateUserRequest;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

@SpringBootTest
@IsolatedPostgresDatabase
@Transactional
class AuthServiceTest {

    @Autowired private AuthService authService;

    @Test
    void registerAndLoginShouldIssueJwtTokens() {
        String email = "jwt-auth-" + UUID.randomUUID() + "@example.com";

        CreateUserRequest registerRequest = new CreateUserRequest();
        registerRequest.setFullName("Auth Verify User");
        registerRequest.setPassword("SecurePass123");
        registerRequest.setEmail(email);
        registerRequest.setRole("patient");
        registerRequest.setPreferredLanguage("en");

        AuthResponse registerResponse = authService.register(registerRequest);

        assertThat(registerResponse).isNotNull();
        assertThat(registerResponse.getAccessToken()).isNotBlank();
        assertThat(registerResponse.getUserId()).isNotNull();

        LoginRequest loginRequest = new LoginRequest();
        loginRequest.setEmail(email);
        loginRequest.setPassword("SecurePass123");

        AuthResponse loginResponse = authService.login(loginRequest);

        assertThat(loginResponse).isNotNull();
        assertThat(loginResponse.getAccessToken()).isNotBlank();
        assertThat(loginResponse.getUserId()).isEqualTo(registerResponse.getUserId());
        assertThat(loginResponse.getRole()).isEqualTo("patient");
    }
}
