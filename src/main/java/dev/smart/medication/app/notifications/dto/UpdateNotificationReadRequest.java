package dev.smart.medication.app.notifications.dto;

import jakarta.validation.constraints.NotNull;

public record UpdateNotificationReadRequest(@NotNull Boolean read) {}
