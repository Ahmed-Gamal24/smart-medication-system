package dev.smart.medication.app.smartbox.service;

import java.util.List;
import java.util.UUID;

import org.springframework.stereotype.Service;

import dev.smart.medication.app.smartbox.entity.BoxCompartment;
import dev.smart.medication.app.smartbox.repository.BoxCompartmentRepository;

@Service
public class BoxCompartmentService {

    private final BoxCompartmentRepository boxCompartmentRepository;

    public BoxCompartmentService(BoxCompartmentRepository boxCompartmentRepository) {
        this.boxCompartmentRepository = boxCompartmentRepository;
    }

    public BoxCompartment createBoxCompartment(BoxCompartment boxCompartment) {
        return boxCompartmentRepository.save(boxCompartment);
    }

    public List<BoxCompartment> getAllBoxCompartments() {
        return boxCompartmentRepository.findAll();
    }

    public BoxCompartment getBoxCompartmentById(UUID id) {
        return boxCompartmentRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Box compartment not found"));
    }

    public BoxCompartment updateBoxCompartment(UUID id, BoxCompartment updatedBoxCompartment) {
        BoxCompartment existing = getBoxCompartmentById(id);
        existing.setBoxId(updatedBoxCompartment.getBoxId());
        existing.setMedicationId(updatedBoxCompartment.getMedicationId());
        existing.setCompartmentNumber(updatedBoxCompartment.getCompartmentNumber());
        existing.setLocked(updatedBoxCompartment.isLocked());
        existing.setLastOpenedAt(updatedBoxCompartment.getLastOpenedAt());
        return boxCompartmentRepository.save(existing);
    }

    public void deleteBoxCompartment(UUID id) {
        BoxCompartment existing = getBoxCompartmentById(id);
        boxCompartmentRepository.delete(existing);
    }
}
