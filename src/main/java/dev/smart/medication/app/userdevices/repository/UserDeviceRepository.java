package dev.smart.medication.app.userdevices.repository;

import dev.smart.medication.app.userdevices.entity.UserDevice;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface UserDeviceRepository extends JpaRepository<UserDevice, UUID> {

    List<UserDevice> findByUserId(UUID userId);

    List<UserDevice> findByUserId(UUID userId, org.springframework.data.domain.Pageable window);
}
