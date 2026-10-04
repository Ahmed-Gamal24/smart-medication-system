package dev.smart.medication.app.notifications.service;

import java.util.List;
import java.util.UUID;

import org.springframework.stereotype.Service;

import dev.smart.medication.app.notifications.entity.Notification;
import dev.smart.medication.app.notifications.repository.NotificationRepository;

@Service
public class NotificationService {

    private final NotificationRepository notificationRepository;

    public NotificationService(NotificationRepository notificationRepository) {
        this.notificationRepository = notificationRepository;
    }

    public Notification createNotification(Notification notification) {
        return notificationRepository.save(notification);
    }

    public List<Notification> getAllNotifications() {
        return notificationRepository.findAll();
    }

    public List<Notification> getNotificationsByUserId(UUID userId) {
        return notificationRepository.findByUserId(userId);
    }

    public Notification getNotificationById(UUID id) {
        return notificationRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Notification not found"));
    }

    public Notification updateNotification(UUID id, Notification updatedNotification) {
        Notification existing = getNotificationById(id);
        existing.setUserId(updatedNotification.getUserId());
        existing.setDoseRecordId(updatedNotification.getDoseRecordId());
        existing.setType(updatedNotification.getType());
        existing.setTitle(updatedNotification.getTitle());
        String body = updatedNotification.getBody() != null ? updatedNotification.getBody()
                : updatedNotification.getMessage();
        existing.setBody(body);
        if (body != null) {
            existing.setMessage(body);
        }
        existing.setRead(updatedNotification.isRead());
        existing.setReadAt(updatedNotification.getReadAt());
        return notificationRepository.save(existing);
    }

    public void deleteNotification(UUID id) {
        Notification existing = getNotificationById(id);
        notificationRepository.delete(existing);
    }
}
