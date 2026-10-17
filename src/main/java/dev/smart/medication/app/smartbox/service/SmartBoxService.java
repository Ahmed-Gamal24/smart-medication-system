package dev.smart.medication.app.smartbox.service;

import dev.smart.medication.app.auth.security.AccessPolicy;
import dev.smart.medication.app.smartbox.entity.SmartBox;
import dev.smart.medication.app.smartbox.repository.SmartBoxRepository;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.UUID;

@Service
@Transactional
public class SmartBoxService {
    private final SmartBoxRepository smartBoxRepository;
    private final AccessPolicy access;
    private final org.springframework.jdbc.core.JdbcTemplate jdbc;

    public SmartBoxService(
            SmartBoxRepository smartBoxRepository,
            AccessPolicy access,
            org.springframework.jdbc.core.JdbcTemplate jdbc) {
        this.smartBoxRepository = smartBoxRepository;
        this.access = access;
        this.jdbc = jdbc;
    }

    public SmartBox createSmartBox(SmartBox smartBox) {
        access.requirePatientWrite(smartBox.getPatientId());
        if (Boolean.TRUE.equals(
                jdbc.queryForObject(
                        "select exists(select 1 from hardware_assets where serial=?)",
                        Boolean.class,
                        smartBox.getDeviceSerialNumber())))
            throw new org.springframework.web.server.ResponseStatusException(
                    org.springframework.http.HttpStatus.CONFLICT,
                    "Use a physical pairing ticket for this provisioned device");
        smartBox.setOnline(false);
        smartBox.setLastSeenAt(null);
        smartBox.setFirmwareVersion(null);
        smartBox.setRegisteredAt(null);
        smartBox.setCreatedAt(null);
        smartBox.setPaired(false);
        return smartBoxRepository.save(smartBox);
    }

    public List<SmartBox> getAllSmartBoxes() {
        return smartBoxRepository.findByPatientIdIn(
                access.readablePatientIds(), dev.smart.medication.app.common.ListWindow.request());
    }

    public SmartBox getSmartBoxById(UUID id) {
        SmartBox box = smartBoxRepository.findById(id).orElseThrow(AccessPolicy::notFound);
        access.requirePatientRead(box.getPatientId());
        return box;
    }

    public SmartBox updateSmartBox(UUID id, SmartBox submitted) {
        SmartBox existing = getSmartBoxById(id);
        access.requirePatientWrite(existing.getPatientId());
        AccessPolicy.sameOwner(existing.getPatientId(), submitted.getPatientId());
        if (!java.util.Objects.equals(
                existing.getDeviceSerialNumber(), submitted.getDeviceSerialNumber()))
            throw new org.springframework.web.server.ResponseStatusException(
                    org.springframework.http.HttpStatus.CONFLICT, "Device serials are immutable");
        existing.setDeviceName(submitted.getDeviceName());
        return smartBoxRepository.save(existing);
    }

    public void deleteSmartBox(UUID id) {
        SmartBox existing = getSmartBoxById(id);
        access.requirePatientWrite(existing.getPatientId());
        jdbc.query(
                "select id from users where id=? for key share",
                (row, n) -> row.getObject(1, UUID.class),
                existing.getPatientId());
        jdbc.query(
                "select id from hardware_assets where paired_box_id=? for update",
                (row, n) -> row.getObject(1, UUID.class),
                id);
        smartBoxRepository.delete(existing);
    }
}
