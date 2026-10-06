package dev.smart.medication.app.auth.service;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Locale;

import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.stereotype.Service;

import dev.smart.medication.app.auth.dto.AuthResponse;
import dev.smart.medication.app.auth.dto.LoginRequest;
import dev.smart.medication.app.user.dto.CreateUserRequest;
import dev.smart.medication.app.user.entity.User;
import dev.smart.medication.app.user.repository.UserRepository;
import dev.smart.medication.app.user.service.UserService;

@Service
public class AuthService {

    private static final Duration TOKEN_LIFETIME = Duration.ofHours(12);

    private final UserService userService;
    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtEncoder jwtEncoder;

    public AuthService(UserService userService, UserRepository userRepository,
            PasswordEncoder passwordEncoder, JwtEncoder jwtEncoder) {
        this.userService = userService;
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtEncoder = jwtEncoder;
    }

    public AuthResponse register(CreateUserRequest request) {
        User user = new User();
        user.setFullName(request.getFullName());
        user.setPasswordHash(request.getPassword());
        user.setEmail(request.getEmail());
        user.setPhone(request.getPhone());
        user.setRole(request.getRole());
        user.setPreferredLanguage(request.getPreferredLanguage());
        user.setProfilePictureUrl(request.getProfilePictureUrl());
        user.setActive(true);
        return createToken(userService.createUser(user));
    }

    public AuthResponse login(LoginRequest request) {
        User user = userRepository.findByEmail(request.getEmail().trim().toLowerCase(Locale.ROOT))
                .filter(User::isActive)
                .filter(existing -> passwordEncoder.matches(request.getPassword(), existing.getPasswordHash()))
                .orElseThrow(() -> new BadCredentialsException("Invalid email or password"));
        return createToken(user);
    }

    private AuthResponse createToken(User user) {
        Instant now = Instant.now();
        JwtClaimsSet claims = JwtClaimsSet.builder()
                .issuer("smart-medication-app")
                .issuedAt(now)
                .expiresAt(now.plus(TOKEN_LIFETIME))
                .subject(user.getEmail())
                .claim("userId", user.getId().toString())
                .claim("roles", List.of(user.getRole().toUpperCase(Locale.ROOT)))
                .build();
        JwsHeader header = JwsHeader.with(MacAlgorithm.HS256).type("JWT").build();
        String token = jwtEncoder.encode(JwtEncoderParameters.from(header, claims)).getTokenValue();
        return new AuthResponse(token, TOKEN_LIFETIME.toSeconds(), user.getId(), user.getRole());
    }
}