package dev.smart.medication.app.userdevices.service;

import java.util.List;
import java.util.UUID;

import org.springframework.stereotype.Service;

import dev.smart.medication.app.userdevices.entity.UserDevice;
import dev.smart.medication.app.userdevices.repository.UserDeviceRepository;

@Service
public class UserDeviceService {

    private final UserDeviceRepository userDeviceRepository;

    public UserDeviceService(UserDeviceRepository userDeviceRepository) {
        this.userDeviceRepository = userDeviceRepository;
    }

    public UserDevice createUserDevice(UserDevice userDevice) {
        return userDeviceRepository.save(userDevice);
    }

    public List<UserDevice> getAllUserDevices() {
        return userDeviceRepository.findAll();
    }

    public List<UserDevice> getUserDevicesByUserId(UUID userId) {
        return userDeviceRepository.findByUserId(userId);
    }

    public UserDevice getUserDeviceById(UUID id) {
        return userDeviceRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("User device not found"));
    }

    public UserDevice updateUserDevice(UUID id, UserDevice updatedDevice) {
        UserDevice existing = getUserDeviceById(id);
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
        userDeviceRepository.delete(existing);
    }
}
