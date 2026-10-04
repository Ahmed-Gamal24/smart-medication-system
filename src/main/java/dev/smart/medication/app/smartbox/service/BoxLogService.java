package dev.smart.medication.app.smartbox.service;

import java.util.List;
import java.util.UUID;

import org.springframework.stereotype.Service;

import dev.smart.medication.app.smartbox.entity.BoxLog;
import dev.smart.medication.app.smartbox.repository.BoxLogRepository;

@Service
public class BoxLogService {

    private final BoxLogRepository boxLogRepository;

    public BoxLogService(BoxLogRepository boxLogRepository) {
        this.boxLogRepository = boxLogRepository;
    }

    public BoxLog createBoxLog(BoxLog boxLog) {
        return boxLogRepository.save(boxLog);
    }

    public List<BoxLog> getAllBoxLogs() {
        return boxLogRepository.findAll();
    }

    public BoxLog getBoxLogById(UUID id) {
        return boxLogRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Box log not found"));
    }

    public BoxLog updateBoxLog(UUID id, BoxLog updatedBoxLog) {
        BoxLog existing = getBoxLogById(id);
        existing.setCompartmentId(updatedBoxLog.getCompartmentId());
        existing.setEventType(updatedBoxLog.getEventType());
        existing.setTriggeredBy(updatedBoxLog.getTriggeredBy());
        existing.setEventTime(updatedBoxLog.getEventTime());
        existing.setSyncedAt(updatedBoxLog.getSyncedAt());
        return boxLogRepository.save(existing);
    }

    public void deleteBoxLog(UUID id) {
        BoxLog existing = getBoxLogById(id);
        boxLogRepository.delete(existing);
    }
}
