package dev.smart.medication.app.doserecords.service;

import dev.smart.medication.app.auth.security.AccessPolicy;
import dev.smart.medication.app.doserecords.entity.DoseRecord;
import dev.smart.medication.app.doserecords.repository.DoseRecordRepository;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.UUID;

@Service
@Transactional
public class DoseRecordService {

    private final AccessPolicy access;
    private final org.springframework.jdbc.core.JdbcTemplate jdbc;

    private final DoseRecordRepository doseRecordRepository;

    public DoseRecordService(
            DoseRecordRepository doseRecordRepository,
            AccessPolicy access,
            org.springframework.jdbc.core.JdbcTemplate jdbc) {
        this.access = access;
        this.jdbc = jdbc;
        this.doseRecordRepository = doseRecordRepository;
    }

    public DoseRecord createDoseRecord(DoseRecord doseRecord) {
        access.requireDoseWrite(doseRecord);
        return doseRecordRepository.save(doseRecord);
    }

    public List<DoseRecord> getAllDoseRecords() {
        return doseRecordRepository.findReadableByPrescriptionIds(
                access.readablePrescriptionIds(),
                dev.smart.medication.app.common.ListWindow.request());
    }

    public List<DoseRecord> getDoseRecordsByPatientId(UUID patientId) {
        access.requireUserRole(patientId, "patient");
        return access.canReadPatient(patientId)
                ? doseRecordRepository.findByPatientId(
                        patientId, dev.smart.medication.app.common.ListWindow.request())
                : List.of();
    }

    public DoseRecord getDoseRecordById(UUID id) {
        DoseRecord value = doseRecordRepository.findById(id).orElseThrow(AccessPolicy::notFound);
        access.requireDoseRead(value);
        return value;
    }

    public DoseRecord updateDoseRecord(UUID id, DoseRecord updatedRecord) {
        DoseRecord existing = getDoseRecordById(id);
        access.requireDoseWrite(existing);
        requireManualRecord(id);
        AccessPolicy.sameOwner(existing.getPatientId(), updatedRecord.getPatientId());
        AccessPolicy.sameOwner(existing.getMedicationId(), updatedRecord.getMedicationId());
        access.requireDoseWrite(updatedRecord);
        existing.setMedicationId(updatedRecord.getMedicationId());
        existing.setPatientId(updatedRecord.getPatientId());
        existing.setScheduleId(updatedRecord.getScheduleId());
        existing.setCompartmentId(updatedRecord.getCompartmentId());
        existing.setScheduledAt(updatedRecord.getScheduledAt());
        existing.setTakenAt(updatedRecord.getTakenAt());
        existing.setStatus(updatedRecord.getStatus());
        existing.setConfirmedBy(updatedRecord.getConfirmedBy());
        existing.setNotes(updatedRecord.getNotes());
        return doseRecordRepository.save(existing);
    }

    private void requireManualRecord(UUID id) {
        if (Boolean.TRUE.equals(
                jdbc.queryForObject(
                        "select exists(select 1 from dose_occurrences where dose_record_id = ?)",
                        Boolean.class,
                        id)))
            throw new org.springframework.web.server.ResponseStatusException(
                    org.springframework.http.HttpStatus.CONFLICT,
                    "Scheduled dose history is managed through occurrence confirmations");
    }

    public void deleteDoseRecord(UUID id) {
        DoseRecord existing = getDoseRecordById(id);
        access.requireDoseWrite(existing);
        requireManualRecord(id);
        doseRecordRepository.delete(existing);
    }
}
