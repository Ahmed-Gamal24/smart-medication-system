package dev.smart.medication.app.smartbox.service;

import dev.smart.medication.app.auth.security.AccessPolicy;
import dev.smart.medication.app.smartbox.entity.BoxLog;
import dev.smart.medication.app.smartbox.repository.BoxLogRepository;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.UUID;

@Service
@Transactional
public class BoxLogService {

    private final AccessPolicy access;

    private final BoxLogRepository boxLogRepository;

    public BoxLogService(BoxLogRepository boxLogRepository, AccessPolicy access) {
        this.access = access;
        this.boxLogRepository = boxLogRepository;
    }

    public BoxLog createBoxLog(BoxLog boxLog) {
        access.requireCompartmentWrite(boxLog.getCompartmentId());
        requireAppEvent(boxLog);
        boxLog.setSyncedAt(java.time.OffsetDateTime.now(java.time.ZoneOffset.UTC));
        return boxLogRepository.save(boxLog);
    }

    public List<BoxLog> getAllBoxLogs() {
        return boxLogRepository.findByCompartmentIdIn(
                access.readableCompartmentIds(),
                dev.smart.medication.app.common.ListWindow.request());
    }

    public BoxLog getBoxLogById(UUID id) {
        BoxLog value = boxLogRepository.findById(id).orElseThrow(AccessPolicy::notFound);
        access.requireCompartmentRead(value.getCompartmentId());
        return value;
    }

    public BoxLog updateBoxLog(UUID id, BoxLog updatedBoxLog) {
        BoxLog existing = getBoxLogById(id);
        access.requireCompartmentWrite(existing.getCompartmentId());
        if (!"app".equals(existing.getTriggeredBy()))
            throw new org.springframework.security.access.AccessDeniedException(
                    "Hardware observations are immutable");
        AccessPolicy.sameOwner(existing.getCompartmentId(), updatedBoxLog.getCompartmentId());
        requireAppEvent(updatedBoxLog);
        existing.setCompartmentId(updatedBoxLog.getCompartmentId());
        existing.setEventType(updatedBoxLog.getEventType());
        existing.setTriggeredBy(updatedBoxLog.getTriggeredBy());
        existing.setEventTime(updatedBoxLog.getEventTime());
        return boxLogRepository.save(existing);
    }

    public void deleteBoxLog(UUID id) {
        BoxLog existing = getBoxLogById(id);
        access.requireCompartmentWrite(existing.getCompartmentId());
        if (!"app".equals(existing.getTriggeredBy()))
            throw new org.springframework.security.access.AccessDeniedException(
                    "Hardware observations are immutable");
        boxLogRepository.delete(existing);
    }

    private void requireAppEvent(BoxLog event) {
        if (!"app".equals(event.getTriggeredBy())) {
            throw new org.springframework.web.server.ResponseStatusException(
                    org.springframework.http.HttpStatus.BAD_REQUEST,
                    "User tokens may only submit app events");
        }
    }
}
