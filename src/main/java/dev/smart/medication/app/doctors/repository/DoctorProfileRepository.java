package dev.smart.medication.app.doctors.repository;

import dev.smart.medication.app.doctors.entity.DoctorProfile;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface DoctorProfileRepository extends JpaRepository<DoctorProfile, UUID> {

    @Query(
            "select d from DoctorProfile d, User u where d.userId = u.id and u.role = 'doctor' and"
                + " u.isActive = true")
    List<DoctorProfile> findApproved();

    @Query(
            "select d from DoctorProfile d, User u where d.userId = u.id and u.role = 'doctor' and"
                + " u.isActive = true")
    List<DoctorProfile> findApproved(org.springframework.data.domain.Pageable window);

    @Query(
            "select d from DoctorProfile d, User u where d.userId = u.id and u.role = 'doctor' and"
                + " u.isActive = true and d.id = :id")
    Optional<DoctorProfile> findApprovedById(UUID id);
}
