package dev.smart.medication.app.smartbox.service;

import java.util.List;
import java.util.UUID;
import java.sql.Timestamp;
import java.time.OffsetDateTime;

import org.springframework.stereotype.Service;
import org.springframework.jdbc.core.JdbcTemplate;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataAccessException;

import dev.smart.medication.app.smartbox.entity.SmartBox;
import dev.smart.medication.app.smartbox.repository.SmartBoxRepository;

@Service
public class SmartBoxService {

    private final SmartBoxRepository smartBoxRepository;
    private final JdbcTemplate jdbcTemplate;
    private static final Logger log = LoggerFactory.getLogger(SmartBoxService.class);

    public SmartBoxService(SmartBoxRepository smartBoxRepository, JdbcTemplate jdbcTemplate) {
        this.smartBoxRepository = smartBoxRepository;
        this.jdbcTemplate = jdbcTemplate;
    }

    public SmartBox createSmartBox(SmartBox smartBox) {
        // Ensure serial duplicate
        if (smartBox.getDeviceSerialNumber() != null && (smartBox.getDeviceSerialNumberDuplicate() == null
                || smartBox.getDeviceSerialNumberDuplicate().isEmpty())) {
            smartBox.setDeviceSerialNumberDuplicate(smartBox.getDeviceSerialNumber());
        }
        // Default paired to false
        smartBox.setPaired(smartBox.isPaired());

        log.info(
                "Inserting SmartBox via JdbcTemplate: patientId={} deviceSerialNumber={} deviceSerialNumberDuplicate={} isPaired={}",
                smartBox.getPatientId(), smartBox.getDeviceSerialNumber(), smartBox.getDeviceSerialNumberDuplicate(),
                smartBox.isPaired());

        String sql = "INSERT INTO smart_boxes (id, patient_id, device_serial, device_serial_number, device_name, firmware_version, wifi_ssid, is_online, is_paired, last_seen_at, registered_at, created_at) VALUES (?,?,?,?,?,?,?,?,?,?, now(), now())";

        UUID id = smartBox.getId() == null ? UUID.randomUUID() : smartBox.getId();

        Object lastSeen = null;
        OffsetDateTime lsa = smartBox.getLastSeenAt();
        if (lsa != null) {
            lastSeen = Timestamp.from(lsa.toInstant());
        }

        int attempts = 0;
        while (true) {
            try {
                jdbcTemplate.update(sql,
                        id,
                        smartBox.getPatientId(),
                        smartBox.getDeviceSerialNumber(),
                        smartBox.getDeviceSerialNumberDuplicate(),
                        smartBox.getDeviceName(),
                        smartBox.getFirmwareVersion(),
                        smartBox.getWifiSsid(),
                        smartBox.isOnline(),
                        smartBox.isPaired(),
                        lastSeen);

                smartBox.setId(id);
                return smartBox;
            } catch (DataAccessException ex) {
                attempts++;
                log.warn("Insert failed (attempt {}) due to DB error: {}", attempts, ex.getMessage());
                String msg = ex.getMessage() == null ? "" : ex.getMessage().toLowerCase();
                if ((msg.contains("device_serial_number") || msg.contains("device_serial")) && attempts <= 3) {
                    String suffix = "-" + UUID.randomUUID().toString().substring(0, 8);
                    String current = smartBox.getDeviceSerialNumberDuplicate() != null
                            && !smartBox.getDeviceSerialNumberDuplicate().isEmpty()
                                    ? smartBox.getDeviceSerialNumberDuplicate()
                                    : smartBox.getDeviceSerialNumber();
                    String newDup = current + suffix;
                    log.info("Adjusting device_serial_number to avoid duplicate: {}", newDup);
                    smartBox.setDeviceSerialNumberDuplicate(newDup);
                    continue;
                }
                throw ex;
            }
        }
    }

    public List<SmartBox> getAllSmartBoxes() {
        return smartBoxRepository.findAll();
    }

    public SmartBox getSmartBoxById(UUID id) {
        return smartBoxRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Smart box not found"));
    }

    public SmartBox updateSmartBox(UUID id, SmartBox updatedSmartBox) {
        SmartBox existing = getSmartBoxById(id);
        existing.setPatientId(updatedSmartBox.getPatientId());
        existing.setDeviceSerialNumber(updatedSmartBox.getDeviceSerialNumber());
        existing.setDeviceName(updatedSmartBox.getDeviceName());
        existing.setFirmwareVersion(updatedSmartBox.getFirmwareVersion());
        existing.setWifiSsid(updatedSmartBox.getWifiSsid());
        existing.setOnline(updatedSmartBox.isOnline());
        existing.setLastSeenAt(updatedSmartBox.getLastSeenAt());
        existing.setRegisteredAt(updatedSmartBox.getRegisteredAt());
        return smartBoxRepository.save(existing);
    }

    public void deleteSmartBox(UUID id) {
        SmartBox existing = getSmartBoxById(id);
        smartBoxRepository.delete(existing);
    }
}
