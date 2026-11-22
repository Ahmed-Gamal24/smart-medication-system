package dev.smart.medication.app.notifications.service;

import dev.smart.medication.app.auth.security.AccessPolicy;
import dev.smart.medication.app.auth.security.CurrentUser;
import dev.smart.medication.app.notifications.entity.Notification;
import dev.smart.medication.app.notifications.repository.NotificationRepository;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

@Service
@Transactional
public class NotificationService {
    private final NotificationRepository notificationRepository;
    private final CurrentUser current;

    public NotificationService(NotificationRepository notificationRepository, CurrentUser current) {
        this.notificationRepository = notificationRepository;
        this.current = current;
    }

    public List<Notification> getAllNotifications() {
        return notificationRepository.findByUserIdOrderByCreatedAtDescIdDesc(
                current.id(), dev.smart.medication.app.common.ListWindow.request());
    }

    public List<Notification> getNotificationsByUserId(UUID userId) {
        current.requireSelf(userId);
        return notificationRepository.findByUserIdOrderByCreatedAtDescIdDesc(
                userId, dev.smart.medication.app.common.ListWindow.request());
    }

    public Notification getNotificationById(UUID id) {
        Notification notification =
                notificationRepository.findById(id).orElseThrow(AccessPolicy::notFound);
        current.requireSelf(notification.getUserId());
        return notification;
    }

    public Notification markRead(UUID id, boolean read) {
        Notification existing = getNotificationById(id);
        existing.setRead(read);
        existing.setReadAt(
                read
                        ? (existing.getReadAt() == null
                                ? OffsetDateTime.now()
                                : existing.getReadAt())
                        : null);
        return notificationRepository.save(existing);
    }

    public void deleteNotification(UUID id) {
        notificationRepository.delete(getNotificationById(id));
    }
}
