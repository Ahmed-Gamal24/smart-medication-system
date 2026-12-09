package dev.smart.medication.app.auth.config;

import com.nimbusds.jose.jwk.source.ImmutableSecret;

import dev.smart.medication.app.auth.security.LiveUserJwtAuthenticationConverter;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtValidators;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;
import org.springframework.security.web.SecurityFilterChain;

import java.nio.charset.StandardCharsets;
import java.time.Clock;

import javax.crypto.SecretKey;
import javax.crypto.spec.SecretKeySpec;

@Configuration
public class SecurityConfig {

    @Bean
    @org.springframework.core.annotation.Order(1)
    SecurityFilterChain hardwareSecurityFilterChain(
            HttpSecurity http,
            dev.smart.medication.app.hardware.HardwareRegistry registry,
            dev.smart.medication.app.auth.security.RateLimits limits)
            throws Exception {
        return http.securityMatcher("/api/hardware/**")
                .csrf(AbstractHttpConfigurer::disable)
                .sessionManagement(
                        session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(authorize -> authorize.anyRequest().hasRole("DEVICE"))
                .addFilterBefore(
                        new dev.smart.medication.app.hardware.HardwareAuthenticationFilter(
                                registry, limits),
                        org.springframework.security.web.access.intercept.AuthorizationFilter.class)
                .build();
    }

    @Bean
    @org.springframework.core.annotation.Order(2)
    SecurityFilterChain securityFilterChain(
            HttpSecurity http, LiveUserJwtAuthenticationConverter authenticationConverter)
            throws Exception {
        return http.headers(
                        headers ->
                                headers.addHeaderWriter(
                                        (request, response) -> {
                                            String path = request.getRequestURI();
                                            if (path.equals("/admin") || path.startsWith("/admin/")) {
                                                response.setHeader("Content-Security-Policy",
                                                        "default-src 'none'; script-src 'self'; connect-src 'self';"
                                                        + " style-src 'self'; img-src 'self'; font-src 'self';"
                                                        + " base-uri 'none'; form-action 'self'; frame-ancestors 'none'");
                                                response.setHeader("Referrer-Policy", "no-referrer");
                                                response.setHeader("Cache-Control", "no-store");
                                            }
                                            if (path.startsWith("/api/admin/") || path.startsWith("/auth/"))
                                                response.setHeader("Cache-Control", "no-store");
                                            if (request.getRequestURI().startsWith("/account/")) {
                                                response.setHeader(
                                                        "Content-Security-Policy",
                                                        "default-src 'none'; script-src 'self';"
                                                            + " connect-src 'self'; style-src"
                                                            + " 'self'; base-uri 'none';"
                                                            + " form-action 'self'; frame-ancestors"
                                                            + " 'none'");
                                                response.setHeader(
                                                        "Referrer-Policy", "no-referrer");
                                                response.setHeader("Cache-Control", "no-store");
                                            }
                                        }))
                .csrf(AbstractHttpConfigurer::disable)
                .sessionManagement(
                        session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(
                        authorize ->
                                authorize
                                        .requestMatchers(
                                                HttpMethod.POST,
                                                "/auth/register",
                                                "/auth/login",
                                                "/auth/admin-login",
                                                "/auth/refresh",
                                                "/auth/request-verification",
                                                "/auth/forgot-password",
                                                "/auth/verify-email",
                                                "/auth/reset-password",
                                                "/auth/confirm-email-change",
                                                "/auth/request-account-deletion",
                                                "/auth/confirm-account-deletion")
                                        .permitAll()
                                        .requestMatchers(
                                                HttpMethod.GET,
                                                "/api/mobile-releases/android/preview",
                                                "/api/doctor-directory/open-data",
                                                "/account/**",
                                                "/admin",
                                                "/admin/**",
                                                "/actuator/health",
                                                "/actuator/health/**",
                                                "/livez",
                                                "/readyz")
                                        .permitAll()
                                        .requestMatchers("/actuator/**")
                                        .hasRole("ADMIN")
                                        .requestMatchers(
                                                "/v3/api-docs/**",
                                                "/swagger-ui/**",
                                                "/swagger-ui.html")
                                        .permitAll()
                                        .requestMatchers(HttpMethod.POST, "/users")
                                        .denyAll()
                                        .requestMatchers("/api/admin/**")
                                        .hasRole("ADMIN")
                                        .anyRequest()
                                        .authenticated())
                .oauth2ResourceServer(
                        resourceServer ->
                                resourceServer.jwt(
                                        jwt ->
                                                jwt.jwtAuthenticationConverter(
                                                        authenticationConverter)))
                .build();
    }

    @Bean
    Clock applicationClock() {
        return Clock.systemUTC();
    }

    @Bean
    PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    @Bean
    JwtDecoder jwtDecoder(@Value("${app.security.jwt.secret}") String secret) {
        NimbusJwtDecoder decoder =
                NimbusJwtDecoder.withSecretKey(secretKey(secret))
                        .macAlgorithm(MacAlgorithm.HS256)
                        .build();
        decoder.setJwtValidator(JwtValidators.createDefaultWithIssuer("smart-medication-app"));
        return decoder;
    }

    @Bean
    JwtEncoder jwtEncoder(@Value("${app.security.jwt.secret}") String secret) {
        return new NimbusJwtEncoder(new ImmutableSecret<>(secretKey(secret)));
    }

    private SecretKey secretKey(String secret) {
        byte[] secretBytes = secret.getBytes(StandardCharsets.UTF_8);
        if (secretBytes.length < 32) {
            throw new IllegalStateException("JWT_SECRET must contain at least 32 bytes");
        }
        return new SecretKeySpec(secretBytes, "HmacSHA256");
    }
}
