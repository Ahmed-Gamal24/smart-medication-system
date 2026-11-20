package dev.smart.medication.app.doctors.repository;

import dev.smart.medication.app.doctors.entity.DoctorProfile;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface DoctorProfileRepository extends JpaRepository<DoctorProfile, UUID> {
    // Public opt-in does not remove a patient's existing, consented clinician identity.
    String VISIBLE =
            """
            from doctor_profiles d join users u on u.id=d.user_id
            where u.role='doctor' and u.is_active and
              (d.directory_visible or d.user_id=:viewer or :administrator or exists(
                select 1 from doctor_patient_relations r where r.doctor_user_id=d.user_id
                  and r.patient_user_id=:viewer and r.status='accepted'))
            """;

    @Query(value = "select d.* " + VISIBLE, nativeQuery = true)
    List<DoctorProfile> findVisible(UUID viewer, boolean administrator, Pageable window);

    @Query(value = "select exists(select 1 " + VISIBLE + " and d.id=:profile)", nativeQuery = true)
    boolean visibleTo(UUID profile, UUID viewer, boolean administrator);

    @Query(
            "select d from DoctorProfile d, User u where d.userId=u.id and u.role='doctor' and"
                + " u.isActive=true and d.id=:id")
    Optional<DoctorProfile> findApprovedById(UUID id);
}
