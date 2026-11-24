package dev.smart.medication.app.discovery;

import static dev.smart.medication.app.discovery.DirectoryModels.*;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalTime;
import java.util.*;

/** SQL and persistence stay here; authorization and transactions belong to PracticeService. */
@Repository
public class ClinicRepository {
    private final JdbcTemplate jdbc;

    public ClinicRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public boolean lockDoctor(UUID doctor) {
        return !jdbc.query(
                        "select id from users where id=? and role='doctor' and is_active for"
                                + " update",
                        (r, n) -> r.getObject(1, UUID.class),
                        doctor)
                .isEmpty();
    }

    public boolean visible(UUID doctor) {
        return Boolean.TRUE.equals(
                jdbc.queryForObject(
                        "select directory_visible from doctor_profiles where user_id=?",
                        Boolean.class,
                        doctor));
    }

    public record Identity(String name, String specialty, String bio) {}

    public Identity identity(UUID doctor) {
        return jdbc.query(
                        "select u.full_name,p.specialty,p.bio from users u join doctor_profiles p"
                                + " on p.user_id=u.id where u.id=?",
                        (r, n) -> new Identity(r.getString(1), r.getString(2), r.getString(3)),
                        doctor)
                .getFirst();
    }

    public void bio(UUID doctor, String value) {
        jdbc.update("update doctor_profiles set bio=? where user_id=?", value, doctor);
    }

    public void visibility(UUID doctor, boolean value) {
        jdbc.update(
                "update doctor_profiles set directory_visible=? where user_id=?", value, doctor);
    }

    public List<Clinic> clinics(UUID doctor, boolean publishedOnly) {
        return clinics(List.of(doctor), publishedOnly, "", "").getOrDefault(doctor, List.of());
    }

    /** Two batched reads for an entire page, regardless of the number of branches. */
    private Map<UUID, List<Clinic>> clinics(
            Collection<UUID> doctors, boolean publishedOnly, String area, String governorate) {
        if (doctors.isEmpty()) return Map.of();
        String ids = "{" + String.join(",", doctors.stream().map(UUID::toString).toList()) + "}";
        String filter =
                " where c.doctor_user_id=any(?::uuid[])"
                        + (publishedOnly ? " and c.published" : "")
                        + " and position(lower(?) in lower(c.area || ' ' || c.address))>0"
                        + " and (?='' or c.governorate=?)";
        Map<UUID, List<Hours>> hours = new HashMap<>();
        jdbc.query(
                "select h.* from doctor_clinic_hours h join doctor_clinics c on c.id=h.clinic_id"
                        + filter
                        + " order by h.day_of_week",
                (org.springframework.jdbc.core.RowCallbackHandler)
                        r ->
                                hours.computeIfAbsent(
                                                r.getObject("clinic_id", UUID.class),
                                                key -> new ArrayList<>())
                                        .add(
                                                new Hours(
                                                        r.getInt("day_of_week"),
                                                        r.getObject("opens_at", LocalTime.class),
                                                        r.getObject("closes_at", LocalTime.class))),
                ids,
                area,
                governorate,
                governorate);
        Map<UUID, List<Clinic>> result = new HashMap<>();
        jdbc.query(
                "select c.* from doctor_clinics c" + filter + " order by c.name,c.id",
                (org.springframework.jdbc.core.RowCallbackHandler)
                        r ->
                                result.computeIfAbsent(
                                                r.getObject("doctor_user_id", UUID.class),
                                                key -> new ArrayList<>())
                                        .add(clinic(r, hours)),
                ids,
                area,
                governorate,
                governorate);
        return result;
    }

    public Optional<UUID> owner(UUID id) {
        return jdbc
                .query(
                        "select doctor_user_id from doctor_clinics where id=?",
                        (r, n) -> r.getObject(1, UUID.class),
                        id)
                .stream()
                .findFirst();
    }

    public boolean referenceId(UUID id) {
        return Boolean.TRUE.equals(
                jdbc.queryForObject(
                        "select exists(select 1 from directory_locations where id=?)",
                        Boolean.class,
                        id));
    }

    public void save(UUID id, UUID doctor, ClinicWrite value) {
        int changed =
                jdbc.update(
                        """
insert into doctor_clinics(id,doctor_user_id,name,area,address,phone,latitude,longitude,timezone,published,governorate)
values (?,?,?,?,?,?,?,?,?,?,?) on conflict (id) do update set
name=excluded.name,area=excluded.area,address=excluded.address,phone=excluded.phone,
latitude=excluded.latitude,longitude=excluded.longitude,timezone=excluded.timezone,
published=excluded.published,governorate=excluded.governorate,revision=doctor_clinics.revision+1,updated_at=now()
where doctor_clinics.doctor_user_id=excluded.doctor_user_id
""",
                        id,
                        doctor,
                        value.name().trim(),
                        value.area().trim(),
                        value.address().trim(),
                        value.phone().trim(),
                        value.latitude(),
                        value.longitude(),
                        value.timezone(),
                        value.published(),
                        value.governorate());
        if (changed != 1) throw PracticeService.missing();
        jdbc.update("delete from doctor_clinic_hours where clinic_id=?", id);
        for (Hours hour : value.hours())
            jdbc.update(
                    "insert into doctor_clinic_hours(clinic_id,day_of_week,opens_at,closes_at)"
                            + " values (?,?,?,?)",
                    id,
                    hour.day(),
                    hour.from(),
                    hour.to());
    }

    public void delete(UUID id) {
        jdbc.update("delete from doctor_clinics where id=?", id);
    }

    private Clinic clinic(ResultSet r, Map<UUID, List<Hours>> hours) throws SQLException {
        UUID id = r.getObject("id", UUID.class);
        return new Clinic(
                id,
                r.getString("name"),
                r.getString("governorate"),
                r.getString("area"),
                r.getString("address"),
                r.getString("phone"),
                r.getDouble("latitude"),
                r.getDouble("longitude"),
                r.getString("timezone"),
                r.getBoolean("published"),
                r.getInt("revision"),
                hours.getOrDefault(id, List.of()));
    }
}
