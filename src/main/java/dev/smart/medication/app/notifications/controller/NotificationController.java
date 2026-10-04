package dev.smart.medication.app.notifications.controller;

import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;

import org.springframework.http.ResponseEntity;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import dev.smart.medication.app.notifications.dto.CreateNotificationRequest;
import dev.smart.medication.app.notifications.dto.NotificationResponse;
import dev.smart.medication.app.notifications.entity.Notification;
import dev.smart.medication.app.notifications.service.NotificationService;

@RestController
@RequestMapping("/api/notifications")
public class NotificationController {

    private final NotificationService notificationService;

    public NotificationController(NotificationService notificationService) {
        this.notificationService = notificationService;
    }

    @PostMapping
    public ResponseEntity<NotificationResponse> createNotification(
            @Valid @RequestBody CreateNotificationRequest request) {
        Notification notification = new Notification();
        notification.setUserId(request.getUserId());
        notification.setDoseRecordId(request.getDoseRecordId());
        notification.setType(request.getType());
        notification.setTitle(request.getTitle());
        String body = request.getBody() != null ? request.getBody() : request.getTitle();
        notification.setBody(body);
        notification.setMessage(body);
        notification.setRead(request.isRead());
        notification.setReadAt(request.getReadAt());

        Notification created = notificationService.createNotification(notification);
        return ResponseEntity.ok(toResponse(created));
    }

    @GetMapping
    public ResponseEntity<List<NotificationResponse>> getNotifications(@RequestParam(required = false) UUID userId) {
        List<Notification> notifications = userId == null
                ? notificationService.getAllNotifications()
                : notificationService.getNotificationsByUserId(userId);

        List<NotificationResponse> response = notifications.stream()
                .map(this::toResponse)
                .collect(Collectors.toList());
        return ResponseEntity.ok(response);
    }

    @GetMapping("/{id}")
    public ResponseEntity<NotificationResponse> getNotificationById(@PathVariable UUID id) {
        return ResponseEntity.ok(toResponse(notificationService.getNotificationById(id)));
    }

    @PutMapping("/{id}")
    public ResponseEntity<NotificationResponse> updateNotification(@PathVariable UUID id,
            @Valid @RequestBody CreateNotificationRequest request) {
        Notification notification = new Notification();
        notification.setUserId(request.getUserId());
        notification.setDoseRecordId(request.getDoseRecordId());
        notification.setType(request.getType());
        notification.setTitle(request.getTitle());
        String body = request.getBody() != null ? request.getBody()
                : request.getMessage() != null ? request.getMessage() : request.getTitle();
        notification.setBody(body);
        notification.setMessage(body);
        notification.setRead(request.isRead());
        notification.setReadAt(request.getReadAt());

        return ResponseEntity.ok(toResponse(notificationService.updateNotification(id, notification)));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> deleteNotification(@PathVariable UUID id) {
        notificationService.deleteNotification(id);
        return ResponseEntity.noContent().build();
    }

    private NotificationResponse toResponse(Notification notification) {
        NotificationResponse response = new NotificationResponse();
        response.setId(notification.getId());
        response.setUserId(notification.getUserId());
        response.setDoseRecordId(notification.getDoseRecordId());
        response.setType(notification.getType());
        response.setTitle(notification.getTitle());
        response.setBody(notification.getBody());
        response.setMessage(notification.getMessage());
        response.setRead(notification.isRead());
        response.setSentAt(notification.getSentAt());
        response.setCreatedAt(notification.getCreatedAt());
        response.setReadAt(notification.getReadAt());
        return response;
    }
}
