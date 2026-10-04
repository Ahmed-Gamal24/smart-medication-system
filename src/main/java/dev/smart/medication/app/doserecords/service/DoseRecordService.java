package dev.smart.medication.app.doserecords.service;

import java.util.List;
import java.util.UUID;

import org.springframework.stereotype.Service;

import dev.smart.medication.app.doserecords.entity.DoseRecord;
import dev.smart.medication.app.doserecords.repository.DoseRecordRepository;

@Service
public class DoseRecordService {

    private final DoseRecordRepository doseRecordRepository;

    public DoseRecordService(DoseRecordRepository doseRecordRepository) {
        this.doseRecordRepository = doseRecordRepository;
    }

    public DoseRecord createDoseRecord(DoseRecord doseRecord) {
        return doseRecordRepository.save(doseRecord);
    }

    public List<DoseRecord> getAllDoseRecords() {
        return doseRecordRepository.findAll();
    }

    public List<DoseRecord> getDoseRecordsByPatientId(UUID patientId) {
        return doseRecordRepository.findByPatientId(patientId);
    }

    public DoseRecord getDoseRecordById(UUID id) {
        return doseRecordRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Dose record not found"));
    }

    public DoseRecord updateDoseRecord(UUID id, DoseRecord updatedRecord) {
        DoseRecord existing = getDoseRecordById(id);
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

    public void deleteDoseRecord(UUID id) {
        DoseRecord existing = getDoseRecordById(id);
        doseRecordRepository.delete(existing);
    }
}
