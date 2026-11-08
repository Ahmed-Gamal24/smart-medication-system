package dev.smart.medication.app.userdevices.service;

import dev.smart.medication.app.auth.security.AccessPolicy;
import dev.smart.medication.app.auth.security.CurrentUser;
import dev.smart.medication.app.userdevices.entity.UserDevice;
import dev.smart.medication.app.userdevices.repository.UserDeviceRepository;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.UUID;

@Service
@Transactional
public class UserDeviceService {

    private final CurrentUser current;

    private final UserDeviceRepository userDeviceRepository;

    public UserDeviceService(UserDeviceRepository userDeviceRepository, CurrentUser current) {
        this.current = current;
        this.userDeviceRepository = userDeviceRepository;
    }

    public UserDevice createUserDevice(UserDevice userDevice) {
        current.requireSelf(userDevice.getUserId());
        return userDeviceRepository.save(userDevice);
    }

    public List<UserDevice> getAllUserDevices() {
        return userDeviceRepository.findByUserId(
                current.id(), dev.smart.medication.app.common.ListWindow.request());
    }

    public List<UserDevice> getUserDevicesByUserId(UUID userId) {
        current.requireSelf(userId);
        return userDeviceRepository.findByUserId(
                userId, dev.smart.medication.app.common.ListWindow.request());
    }

    public UserDevice getUserDeviceById(UUID id) {
        UserDevice value = userDeviceRepository.findById(id).orElseThrow(AccessPolicy::notFound);
        current.requireSelf(value.getUserId());
        return value;
    }

    public UserDevice updateUserDevice(UUID id, UserDevice updatedDevice) {
        UserDevice existing = getUserDeviceById(id);
        current.requireSelf(existing.getUserId());
        AccessPolicy.sameOwner(existing.getUserId(), updatedDevice.getUserId());
        existing.setUserId(updatedDevice.getUserId());
        existing.setFcmToken(updatedDevice.getFcmToken());
        existing.setDeviceType(updatedDevice.getDeviceType());
        existing.setDeviceName(updatedDevice.getDeviceName());
        existing.setActive(updatedDevice.isActive());
        existing.setLastUsedAt(updatedDevice.getLastUsedAt());
        return userDeviceRepository.save(existing);
    }

    public void deleteUserDevice(UUID id) {
        UserDevice existing = getUserDeviceById(id);
        current.requireSelf(existing.getUserId());
        userDeviceRepository.delete(existing);
    }
}
