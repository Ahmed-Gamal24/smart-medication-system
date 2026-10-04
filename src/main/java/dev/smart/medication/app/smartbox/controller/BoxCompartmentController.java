package dev.smart.medication.app.smartbox.controller;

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

import dev.smart.medication.app.smartbox.dto.BoxCompartmentResponse;
import dev.smart.medication.app.smartbox.dto.CreateBoxCompartmentRequest;
import dev.smart.medication.app.smartbox.entity.BoxCompartment;
import dev.smart.medication.app.smartbox.service.BoxCompartmentService;

@RestController
@RequestMapping("/api/box-compartments")
public class BoxCompartmentController {

    private final BoxCompartmentService boxCompartmentService;

    public BoxCompartmentController(BoxCompartmentService boxCompartmentService) {
        this.boxCompartmentService = boxCompartmentService;
    }

    @PostMapping
    public ResponseEntity<BoxCompartmentResponse> createBoxCompartment(
            @Valid @RequestBody CreateBoxCompartmentRequest request) {
        BoxCompartment boxCompartment = new BoxCompartment();
        boxCompartment.setBoxId(request.getBoxId());
        boxCompartment.setMedicationId(request.getMedicationId());
        boxCompartment.setCompartmentNumber(request.getCompartmentNumber());
        boxCompartment.setLocked(request.isLocked());
        boxCompartment.setLastOpenedAt(request.getLastOpenedAt());

        BoxCompartment created = boxCompartmentService.createBoxCompartment(boxCompartment);
        return ResponseEntity.ok(mapToResponse(created));
    }

    @GetMapping
    public ResponseEntity<List<BoxCompartmentResponse>> getAllBoxCompartments() {
        List<BoxCompartmentResponse> response = boxCompartmentService.getAllBoxCompartments().stream()
                .map(this::mapToResponse)
                .collect(Collectors.toList());
        return ResponseEntity.ok(response);
    }

    @GetMapping("/{id}")
    public ResponseEntity<BoxCompartmentResponse> getBoxCompartment(@PathVariable UUID id) {
        return ResponseEntity.ok(mapToResponse(boxCompartmentService.getBoxCompartmentById(id)));
    }

    @PutMapping("/{id}")
    public ResponseEntity<BoxCompartmentResponse> updateBoxCompartment(@PathVariable UUID id,
            @Valid @RequestBody CreateBoxCompartmentRequest request) {
        BoxCompartment boxCompartment = new BoxCompartment();
        boxCompartment.setBoxId(request.getBoxId());
        boxCompartment.setMedicationId(request.getMedicationId());
        boxCompartment.setCompartmentNumber(request.getCompartmentNumber());
        boxCompartment.setLocked(request.isLocked());
        boxCompartment.setLastOpenedAt(request.getLastOpenedAt());

        return ResponseEntity.ok(mapToResponse(boxCompartmentService.updateBoxCompartment(id, boxCompartment)));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> deleteBoxCompartment(@PathVariable UUID id) {
        boxCompartmentService.deleteBoxCompartment(id);
        return ResponseEntity.noContent().build();
    }

    private BoxCompartmentResponse mapToResponse(BoxCompartment boxCompartment) {
        BoxCompartmentResponse response = new BoxCompartmentResponse();
        response.setId(boxCompartment.getId());
        response.setBoxId(boxCompartment.getBoxId());
        response.setMedicationId(boxCompartment.getMedicationId());
        response.setCompartmentNumber(boxCompartment.getCompartmentNumber());
        response.setLocked(boxCompartment.isLocked());
        response.setLastOpenedAt(boxCompartment.getLastOpenedAt());
        return response;
    }
}
