package dev.smart.medication.app.notifications.repository;

import dev.smart.medication.app.notifications.entity.Notification;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface NotificationRepository extends JpaRepository<Notification, UUID> {

    List<Notification> findByUserId(UUID userId);

    List<Notification> findByUserIdOrderByCreatedAtDescIdDesc(
            UUID userId, org.springframework.data.domain.Pageable window);
}
