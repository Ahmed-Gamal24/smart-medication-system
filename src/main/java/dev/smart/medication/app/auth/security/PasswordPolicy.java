package dev.smart.medication.app.auth.security;

import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;

public final class PasswordPolicy {
    private PasswordPolicy() {}

    public static void validate(String password) {
        if (password == null
                || password.isBlank()
                || password.length() < 8
                || exceedsByteLimit(password)) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Passwords must contain at least 8 characters and at most 72 UTF-8 bytes");
        }
    }

    public static boolean exceedsByteLimit(String password) {
        return password != null && password.getBytes(StandardCharsets.UTF_8).length > 72;
    }
}
