package dev.smart.medication.app.smartbox.service;

import dev.smart.medication.app.auth.security.AccessPolicy;
import dev.smart.medication.app.smartbox.entity.BoxCompartment;
import dev.smart.medication.app.smartbox.repository.BoxCompartmentRepository;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.UUID;

@Service
@Transactional
public class BoxCompartmentService {

    private final AccessPolicy access;
    private final org.springframework.jdbc.core.JdbcTemplate jdbc;
    private final java.time.Clock clock;

    private final BoxCompartmentRepository boxCompartmentRepository;

    public BoxCompartmentService(
            BoxCompartmentRepository boxCompartmentRepository,
            AccessPolicy access,
            org.springframework.jdbc.core.JdbcTemplate jdbc,
            java.time.Clock clock) {
        this.access = access;
        this.jdbc = jdbc;
        this.clock = clock;
        this.boxCompartmentRepository = boxCompartmentRepository;
    }

    public BoxCompartment createBoxCompartment(BoxCompartment boxCompartment) {
        access.requireBoxWrite(boxCompartment.getBoxId());
        lockConfiguration(boxCompartment.getBoxId());
        validateMedication(boxCompartment);
        boxCompartment.setLastOpenedAt(null);
        return boxCompartmentRepository.save(boxCompartment);
    }

    public List<BoxCompartment> getAllBoxCompartments() {
        return getAllBoxCompartments(null);
    }

    public List<BoxCompartment> getAllBoxCompartments(UUID boxId) {
        var ids = access.readableBoxIds();
        if (boxId != null) {
            access.requireBoxRead(boxId);
            ids = List.of(boxId);
        }
        return boxCompartmentRepository.findByBoxIdIn(
                ids, dev.smart.medication.app.common.ListWindow.request());
    }

    public BoxCompartment getBoxCompartmentById(UUID id) {
        BoxCompartment value =
                boxCompartmentRepository.findById(id).orElseThrow(AccessPolicy::notFound);
        access.requireBoxRead(value.getBoxId());
        return value;
    }

    public BoxCompartment updateBoxCompartment(UUID id, BoxCompartment updatedBoxCompartment) {
        BoxCompartment existing = getBoxCompartmentById(id);
        access.requireBoxWrite(existing.getBoxId());
        lockConfiguration(existing.getBoxId());
        AccessPolicy.sameOwner(existing.getBoxId(), updatedBoxCompartment.getBoxId());
        validateMedication(updatedBoxCompartment);
        existing.setBoxId(updatedBoxCompartment.getBoxId());
        existing.setMedicationId(updatedBoxCompartment.getMedicationId());
        existing.setCompartmentNumber(updatedBoxCompartment.getCompartmentNumber());
        existing.setLocked(updatedBoxCompartment.isLocked());
        return boxCompartmentRepository.save(existing);
    }

    public void deleteBoxCompartment(UUID id) {
        BoxCompartment existing = getBoxCompartmentById(id);
        access.requireBoxWrite(existing.getBoxId());
        lockConfiguration(existing.getBoxId());
        boxCompartmentRepository.delete(existing);
    }

    public record MedicationLabel(String drugName, String dosage) {}

    public java.util.Map<UUID, MedicationLabel> medicationLabels(List<BoxCompartment> values) {
        if (values.isEmpty()) return java.util.Map.of();
        var boxIds = values.stream().map(BoxCompartment::getBoxId).distinct().toList();
        for (UUID box : boxIds) access.requireBoxRead(box);
        var ids = values.stream().map(BoxCompartment::getId).toList();
        var labels = new java.util.HashMap<UUID, MedicationLabel>();
        new org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate(jdbc)
                .query(
                        """
                        select c.id,m.drug_name,m.dosage from box_compartments c join smart_boxes b on b.id=c.box_id
                          join medications m on m.id=c.medication_id join prescriptions p on p.id=m.prescription_id and p.patient_id=b.patient_id
                        where c.id in (:ids)
                        """,
                        java.util.Map.of("ids", ids),
                        row -> {
                            labels.put(
                                    row.getObject(1, UUID.class),
                                    new MedicationLabel(row.getString(2), row.getString(3)));
                        });
        return labels;
    }

    private void lockConfiguration(UUID boxId) {
        // Serialize owner changes with pairing/erasure before locking hardware, then slots.
        UUID patient = access.box(boxId).getPatientId();
        jdbc.query(
                "select id from users where id=? for update",
                (row, n) -> row.getObject(1, UUID.class),
                patient);
        jdbc.query(
                "select id from hardware_assets where paired_box_id=? for update",
                (row, n) -> row.getObject(1, UUID.class),
                boxId);
    }

    private void validateMedication(BoxCompartment compartment) {
        var counts =
                jdbc.query(
                        "select slot_count from hardware_assets where paired_box_id=?",
                        (row, n) -> row.getInt(1),
                        compartment.getBoxId());
        int maximum = counts.isEmpty() ? 64 : counts.getFirst();
        if (compartment.getCompartmentNumber() == null
                || compartment.getCompartmentNumber() < 1
                || compartment.getCompartmentNumber() > maximum)
            throw new org.springframework.web.server.ResponseStatusException(
                    org.springframework.http.HttpStatus.BAD_REQUEST,
                    "Compartment position exceeds this device's physical slot count");
        if (compartment.getMedicationId() != null) {
            AccessPolicy.sameOwner(
                    access.box(compartment.getBoxId()).getPatientId(),
                    access.medicationPatientId(compartment.getMedicationId()));
            boolean eligible =
                    Boolean.TRUE.equals(
                            jdbc.queryForObject(
                                    """
                                    select m.is_active and p.status='active'
                                      and (p.end_date is null or p.end_date >= (?::timestamptz at time zone coalesce(pp.timezone,'Africa/Cairo'))::date)
                                      and (m.total_days is null or p.start_date + m.total_days > (?::timestamptz at time zone coalesce(pp.timezone,'Africa/Cairo'))::date)
                                    from medications m join prescriptions p on p.id=m.prescription_id
                                    left join patient_profiles pp on pp.user_id=p.patient_id where m.id=?
                                    """,
                                    Boolean.class,
                                    java.time.OffsetDateTime.now(clock),
                                    java.time.OffsetDateTime.now(clock),
                                    compartment.getMedicationId()));
            if (!eligible)
                throw new org.springframework.web.server.ResponseStatusException(
                        org.springframework.http.HttpStatus.CONFLICT,
                        "Choose an active medication whose treatment course has not ended");
        }
    }
}
