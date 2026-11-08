package dev.smart.medication.app.caregivers.service;

import dev.smart.medication.app.auth.security.AccessPolicy;
import dev.smart.medication.app.auth.security.CurrentUser;
import dev.smart.medication.app.caregivers.entity.CaregiverRelation;
import dev.smart.medication.app.caregivers.repository.CaregiverRelationRepository;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Set;
import java.util.UUID;

@Service
@Transactional
public class CaregiverRelationService {
    private final CaregiverRelationRepository caregiverRelationRepository;
    private final AccessPolicy access;
    private final CurrentUser current;

    public CaregiverRelationService(
            CaregiverRelationRepository caregiverRelationRepository,
            AccessPolicy access,
            CurrentUser current) {
        this.caregiverRelationRepository = caregiverRelationRepository;
        this.access = access;
        this.current = current;
    }

    public CaregiverRelation createCaregiverRelation(CaregiverRelation relation) {
        current.requireVerifiedEmail();
        current.requireRole("caregiver");
        current.requireSelf(relation.getCaregiverUserId());
        access.requireUserRole(relation.getPatientUserId(), "patient");
        if (relation.getStatus() != null && !"pending".equals(relation.getStatus())) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "New requests must be pending");
        }
        validateRelationType(relation.getRelationType());
        relation.setStatus("pending");
        relation.setCanReceiveAlerts(false);
        relation.setLinkedAt(OffsetDateTime.now());
        relation.setRespondedAt(null);
        return caregiverRelationRepository.save(relation);
    }

    public List<CaregiverRelation> getAllCaregiverRelations() {
        return caregiverRelationRepository.findByCaregiverUserIdOrPatientUserId(
                current.id(), current.id(), dev.smart.medication.app.common.ListWindow.request());
    }

    public CaregiverRelation getCaregiverRelationById(UUID id) {
        CaregiverRelation relation =
                caregiverRelationRepository.findById(id).orElseThrow(AccessPolicy::notFound);
        CurrentUser.require(
                current.id().equals(relation.getPatientUserId())
                        || current.id().equals(relation.getCaregiverUserId()));
        return relation;
    }

    public CaregiverRelation updateCaregiverRelation(UUID id, CaregiverRelation submitted) {
        CaregiverRelation existing = getCaregiverRelationById(id);
        current.requireRole("patient");
        current.requireSelf(existing.getPatientUserId());
        AccessPolicy.sameOwner(existing.getPatientUserId(), submitted.getPatientUserId());
        AccessPolicy.sameOwner(existing.getCaregiverUserId(), submitted.getCaregiverUserId());
        validateRelationType(submitted.getRelationType());
        String next = submitted.getStatus();
        if ("accepted".equals(next)) current.requireVerifiedEmail();
        String previous = existing.getStatus();
        boolean allowed =
                previous.equals(next)
                        || ("pending".equals(previous)
                                && Set.of("accepted", "rejected")
                                        .contains(next == null ? "" : next))
                        || ("accepted".equals(previous) && "revoked".equals(next));
        if (!allowed) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "Invalid caregiver status transition");
        }
        if (!previous.equals(next)) {
            existing.setRespondedAt(OffsetDateTime.now());
        }
        existing.setStatus(next);
        existing.setRelationType(submitted.getRelationType());
        existing.setCanReceiveAlerts("accepted".equals(next) && submitted.isCanReceiveAlerts());
        return caregiverRelationRepository.save(existing);
    }

    public void deleteCaregiverRelation(UUID id) {
        caregiverRelationRepository.delete(getCaregiverRelationById(id));
    }

    private void validateRelationType(String type) {
        if (type != null && !Set.of("family", "friend", "caregiver", "nurse", "other").contains(type)) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "Invalid caregiver relation type");
        }
    }
}
