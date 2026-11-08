package dev.smart.medication.app.auth.service;

import dev.smart.medication.app.auth.dto.AuthResponse;
import dev.smart.medication.app.auth.dto.LoginRequest;
import dev.smart.medication.app.auth.security.PasswordPolicy;
import dev.smart.medication.app.auth.session.SessionService;
import dev.smart.medication.app.user.dto.CreateUserRequest;
import dev.smart.medication.app.user.entity.User;
import dev.smart.medication.app.user.repository.UserRepository;
import dev.smart.medication.app.user.service.UserService;

import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Locale;

@Service
@Transactional
public class AuthService {

    private final UserService userService;
    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final SessionService sessions;
    private final AccountActions actions;
    private final dev.smart.medication.app.auth.security.RateLimits limits;
    private final boolean rateLimitEnabled;
    private final String dummyHash;
    private final dev.smart.medication.app.common.AuditService audit;

    public AuthService(
            UserService userService,
            UserRepository userRepository,
            PasswordEncoder passwordEncoder,
            SessionService sessions,
            AccountActions actions,
            dev.smart.medication.app.auth.security.RateLimits limits,
            dev.smart.medication.app.common.AuditService audit,
            @org.springframework.beans.factory.annotation.Value(
                            "${app.security.rate-limit.enabled:true}")
                    boolean rateLimitEnabled) {
        this.userService = userService;
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.sessions = sessions;
        this.actions = actions;
        this.limits = limits;
        this.audit = audit;
        this.rateLimitEnabled = rateLimitEnabled;
        this.dummyHash = passwordEncoder.encode(java.util.UUID.randomUUID().toString());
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
        User created = userService.createUser(user);
        actions.issueInitialVerification(created);
        return sessions.start(created);
    }

    public AuthResponse login(LoginRequest request) {
        if (PasswordPolicy.exceedsByteLimit(request.getPassword())) {
            throw new BadCredentialsException("Invalid email or password");
        }
        String email = request.getEmail().trim().toLowerCase(Locale.ROOT);
        if (rateLimitEnabled)
            limits.consume("login-email", email, 10, java.time.Duration.ofMinutes(15));
        User user = userRepository.findLockedByEmail(email).orElse(null);
        boolean matches =
                passwordEncoder.matches(
                        request.getPassword(), user == null ? dummyHash : user.getPasswordHash());
        if (user == null || !user.isActive() || !matches)
            throw new BadCredentialsException("Invalid email or password");
        if (rateLimitEnabled) limits.clear("login-email", email);
        return sessions.start(user);
    }

    public AuthResponse loginAdministrator(LoginRequest request) {
        AuthResponse response = login(request);
        if (!"admin".equals(response.getRole()) || !response.isEmailVerified())
            throw new BadCredentialsException("Invalid email or password");
        audit.record("ADMINISTRATOR_SIGNED_IN", response.getUserId(), response.getUserId(), java.util.Map.of());
        return response;
    }
}
