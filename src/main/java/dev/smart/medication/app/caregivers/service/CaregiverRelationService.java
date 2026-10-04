package dev.smart.medication.app.caregivers.service;

import java.util.List;
import java.util.UUID;

import org.springframework.stereotype.Service;

import dev.smart.medication.app.caregivers.entity.CaregiverRelation;
import dev.smart.medication.app.caregivers.repository.CaregiverRelationRepository;

@Service
public class CaregiverRelationService {

    private final CaregiverRelationRepository caregiverRelationRepository;

    public CaregiverRelationService(CaregiverRelationRepository caregiverRelationRepository) {
        this.caregiverRelationRepository = caregiverRelationRepository;
    }

    public CaregiverRelation createCaregiverRelation(CaregiverRelation caregiverRelation) {
        return caregiverRelationRepository.save(caregiverRelation);
    }

    public List<CaregiverRelation> getAllCaregiverRelations() {
        return caregiverRelationRepository.findAll();
    }

    public CaregiverRelation getCaregiverRelationById(UUID id) {
        return caregiverRelationRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Caregiver relation not found"));
    }

    public CaregiverRelation updateCaregiverRelation(UUID id, CaregiverRelation updatedRelation) {
        CaregiverRelation existing = getCaregiverRelationById(id);
        existing.setCaregiverUserId(updatedRelation.getCaregiverUserId());
        existing.setPatientUserId(updatedRelation.getPatientUserId());
        existing.setRelationType(updatedRelation.getRelationType());
        existing.setStatus(updatedRelation.getStatus());
        existing.setCanReceiveAlerts(updatedRelation.isCanReceiveAlerts());
        existing.setLinkedAt(updatedRelation.getLinkedAt());
        existing.setRespondedAt(updatedRelation.getRespondedAt());
        return caregiverRelationRepository.save(existing);
    }

    public void deleteCaregiverRelation(UUID id) {
        CaregiverRelation existing = getCaregiverRelationById(id);
        caregiverRelationRepository.delete(existing);
    }
}
