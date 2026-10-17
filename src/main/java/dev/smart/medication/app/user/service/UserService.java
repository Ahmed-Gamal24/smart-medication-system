package dev.smart.medication.app.user.service;

import dev.smart.medication.app.auth.security.CurrentUser;
import dev.smart.medication.app.auth.security.PasswordPolicy;
import dev.smart.medication.app.auth.service.AccountActions;
import dev.smart.medication.app.auth.session.SessionStore;
import dev.smart.medication.app.user.UserIsNotFoundException;
import dev.smart.medication.app.user.dto.UpdateUserRequest;
import dev.smart.medication.app.user.entity.User;
import dev.smart.medication.app.user.repository.UserRepository;

import org.springframework.http.HttpStatus;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Locale;
import java.util.UUID;

@Service
public class UserService {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final CurrentUser current;
    private final SessionStore sessions;
    private final AccountActions actions;

    public UserService(
            UserRepository userRepository,
            PasswordEncoder passwordEncoder,
            CurrentUser current,
            SessionStore sessions,
            AccountActions actions) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.current = current;
        this.sessions = sessions;
        this.actions = actions;
    }

    public User createUser(User user) {
        if ("doctor".equals(user.getRole())) {
            throw new AccessDeniedException("Doctor accounts require operator approval");
        }
        if (!List.of("patient", "caregiver").contains(user.getRole())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid registration role");
        }
        PasswordPolicy.validate(user.getPasswordHash());
        user.setEmail(normalizeEmail(user.getEmail()));
        if (userRepository.findByEmail(user.getEmail()).isPresent()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Email is already registered");
        }
        user.setPasswordHash(passwordEncoder.encode(user.getPasswordHash()));
        return userRepository.saveAndFlush(user);
    }

    public List<User> getAllUsers() {
        return List.of(getUserById(current.id()));
    }

    public User getUserById(UUID id) {
        current.requireSelf(id);
        return userRepository
                .findById(id)
                .orElseThrow(() -> new UserIsNotFoundException("User not found"));
    }

    public User getUserByEmail(String email) {
        String normalized = normalizeEmail(email);
        CurrentUser.require(current.get().email().equals(normalized));
        return userRepository
                .findByEmail(normalized)
                .orElseThrow(() -> new UserIsNotFoundException("User not found"));
    }

    @Transactional
    public User updateUser(UUID id, UpdateUserRequest request) {
        User existing = lockedSelf(id);
        String email = normalizeEmail(request.email());
        if (!email.equals(existing.getEmail())) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT, "Use the confirmed email-change workflow");
        }
        existing.setFullName(request.fullName());
        existing.setPhone(request.phone());
        existing.setPreferredLanguage(request.preferredLanguage());
        existing.setProfilePictureUrl(request.profilePictureUrl());
        return userRepository.save(existing);
    }

    @Transactional
    public void changePassword(UUID id, String currentPassword, String newPassword) {
        User existing = lockedSelf(id);
        if (PasswordPolicy.exceedsByteLimit(currentPassword)
                || !passwordEncoder.matches(currentPassword, existing.getPasswordHash())) {
            throw new BadCredentialsException("Invalid current password");
        }
        PasswordPolicy.validate(newPassword);
        existing.setPasswordHash(passwordEncoder.encode(newPassword));
        existing.invalidateCredentials();
        sessions.revokeAll(id);
        actions.invalidateAll(id);
        userRepository.save(existing);
    }

    public void deleteUser(UUID id) {
        User existing = getUserById(id);
        throw new ResponseStatusException(
                HttpStatus.CONFLICT, "Use the email-confirmed account deletion workflow");
    }

    private User lockedSelf(UUID id) {
        current.requireSelf(id);
        return userRepository
                .findLockedById(id)
                .orElseThrow(() -> new UserIsNotFoundException("User not found"));
    }

    private String normalizeEmail(String email) {
        return email.trim().toLowerCase(Locale.ROOT);
    }
}
