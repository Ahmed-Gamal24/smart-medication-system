package dev.smart.medication.app.caregivers.controller;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;

import org.springframework.http.ResponseEntity;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import dev.smart.medication.app.caregivers.dto.CaregiverRelationResponse;
import dev.smart.medication.app.caregivers.dto.CreateCaregiverRelationRequest;
import dev.smart.medication.app.caregivers.entity.CaregiverRelation;
import dev.smart.medication.app.caregivers.service.CaregiverRelationService;

@RestController
@RequestMapping("/caregivers")
public class CaregiverRelationController {

    private final CaregiverRelationService caregiverRelationService;

    public CaregiverRelationController(CaregiverRelationService caregiverRelationService) {
        this.caregiverRelationService = caregiverRelationService;
    }

    @PostMapping
    public ResponseEntity<CaregiverRelationResponse> createCaregiverRelation(
            @Valid @RequestBody CreateCaregiverRelationRequest request) {
        CaregiverRelation relation = new CaregiverRelation();
        relation.setCaregiverUserId(request.getCaregiverUserId());
        relation.setPatientUserId(request.getPatientUserId());
        relation.setRelationType(request.getRelationType());
        relation.setStatus(request.getStatus());
        relation.setCanReceiveAlerts(request.isCanReceiveAlerts());
        relation.setLinkedAt(request.getLinkedAt() == null ? null : OffsetDateTime.parse(request.getLinkedAt()));
        relation.setRespondedAt(
                request.getRespondedAt() == null ? null : OffsetDateTime.parse(request.getRespondedAt()));

        CaregiverRelation saved = caregiverRelationService.createCaregiverRelation(relation);
        return ResponseEntity.created(null).body(toResponse(saved));
    }

    @GetMapping
    public List<CaregiverRelationResponse> getAllCaregiverRelations() {
        return caregiverRelationService.getAllCaregiverRelations().stream()
                .map(this::toResponse)
                .collect(Collectors.toList());
    }

    @GetMapping("/{id}")
    public CaregiverRelationResponse getCaregiverRelationById(@PathVariable UUID id) {
        return toResponse(caregiverRelationService.getCaregiverRelationById(id));
    }

    @PutMapping("/{id}")
    public CaregiverRelationResponse updateCaregiverRelation(@PathVariable UUID id,
            @Valid @RequestBody CreateCaregiverRelationRequest request) {
        CaregiverRelation relation = new CaregiverRelation();
        relation.setCaregiverUserId(request.getCaregiverUserId());
        relation.setPatientUserId(request.getPatientUserId());
        relation.setRelationType(request.getRelationType());
        relation.setStatus(request.getStatus());
        relation.setCanReceiveAlerts(request.isCanReceiveAlerts());
        relation.setLinkedAt(request.getLinkedAt() == null ? null : OffsetDateTime.parse(request.getLinkedAt()));
        relation.setRespondedAt(
                request.getRespondedAt() == null ? null : OffsetDateTime.parse(request.getRespondedAt()));

        return toResponse(caregiverRelationService.updateCaregiverRelation(id, relation));
    }

    @DeleteMapping("/{id}")
    public void deleteCaregiverRelation(@PathVariable UUID id) {
        caregiverRelationService.deleteCaregiverRelation(id);
    }

    private CaregiverRelationResponse toResponse(CaregiverRelation relation) {
        CaregiverRelationResponse response = new CaregiverRelationResponse();
        response.setId(relation.getId());
        response.setCaregiverUserId(relation.getCaregiverUserId());
        response.setPatientUserId(relation.getPatientUserId());
        response.setRelationType(relation.getRelationType());
        response.setStatus(relation.getStatus());
        response.setCanReceiveAlerts(relation.isCanReceiveAlerts());
        response.setLinkedAt(relation.getLinkedAt());
        response.setRespondedAt(relation.getRespondedAt());
        return response;
    }
}
