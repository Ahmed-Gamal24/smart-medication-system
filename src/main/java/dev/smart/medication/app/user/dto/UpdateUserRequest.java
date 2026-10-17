package dev.smart.medication.app.user.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record UpdateUserRequest(
        @NotBlank @Size(max = 255) String fullName,
        @NotBlank @Email @Size(max = 255) String email,
        @Size(max = 255) String phone,
        @NotBlank @Pattern(regexp = "ar|en") String preferredLanguage,
        @Size(max = 255) String profilePictureUrl) {}
