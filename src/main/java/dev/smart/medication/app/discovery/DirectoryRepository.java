package dev.smart.medication.app.discovery;

import static dev.smart.medication.app.discovery.DirectoryModels.*;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalTime;
import java.util.*;

/** Read-only public directory projection. Practice writes remain in ClinicRepository. */
@Repository
public class DirectoryRepository {
    private final JdbcTemplate jdbc;

    public DirectoryRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** Two batched reads for an entire page, regardless of the number of branches. */
    private Map<UUID, List<Clinic>> clinics(
            Collection<UUID> doctors, String area, String governorate) {
        if (doctors.isEmpty()) return Map.of();
        String ids = "{" + String.join(",", doctors.stream().map(UUID::toString).toList()) + "}";
        String filter =
                " where c.provider_id=any(?::uuid[])"
                        + " and position(lower(?) in lower(c.area || ' ' || c.address))>0"
                        + " and (?='' or c.governorate=?)";
        Map<UUID, List<Hours>> hours = new HashMap<>();
        jdbc.query(
                "select h.* from doctor_clinic_hours h join public_directory_clinics c on"
                        + " c.id=h.clinic_id"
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
                "select c.* from public_directory_clinics c" + filter + " order by c.name,c.id",
                (org.springframework.jdbc.core.RowCallbackHandler)
                        r ->
                                result.computeIfAbsent(
                                                r.getObject("provider_id", UUID.class),
                                                key -> new ArrayList<>())
                                        .add(clinic(r, hours)),
                ids,
                area,
                governorate,
                governorate);
        return result;
    }

    private static final String PUBLIC_DOCTOR =
            """
            from public_directory_providers p where true
            """;

    public Optional<Doctor> doctor(UUID id, boolean includeExternal) {
        return jdbc
                .query(
                        "select p.id,p.name,p.specialty,p.bio "
                                + PUBLIC_DOCTOR
                                + " and p.id=? and (? or not p.external)",
                        (r, n) ->
                                new Doctor(
                                        r.getObject("id", UUID.class),
                                        r.getString("name"),
                                        r.getString("specialty"),
                                        r.getString("bio"),
                                        clinics(List.of(id), "", "").getOrDefault(id, List.of())),
                        id,
                        includeExternal)
                .stream()
                .filter(d -> !d.clinics().isEmpty())
                .findFirst();
    }

    public List<String> specialties(boolean includeExternal) {
        return jdbc.query(
                "select distinct p.specialty "
                        + PUBLIC_DOCTOR
                        + " and exists(select 1 from public_directory_clinics c where"
                        + " c.provider_id=p.id and c.published) and p.specialty<>'' and (? or not"
                        + " p.external) order by p.specialty",
                (r, n) -> r.getString(1),
                includeExternal);
    }

    public DirectoryPage search(
            boolean includeExternal,
            String[] specialtyAliases,
            String area,
            String governorate,
            String name,
            Double latitude,
            Double longitude,
            int limit,
            long offset) {
        // Rank matching branches before pagination: one result per doctor, never one per clinic.
        double lat = latitude == null ? 0 : latitude, lon = longitude == null ? 0 : longitude;
        String distance =
                latitude == null
                        ? "null::double precision"
                        : """
6371.0088 * 2 * asin(sqrt(least(1.0, greatest(0.0,
power(sin(radians(c.latitude-?)/2),2) + cos(radians(?))*cos(radians(c.latitude))*
power(sin(radians(c.longitude-?)/2),2)))))
""";
        var args = new ArrayList<Object>();
        if (latitude != null) Collections.addAll(args, lat, lat, lon);
        Collections.addAll(
                args,
                includeExternal,
                area,
                governorate,
                governorate,
                specialtyAliases.length == 0,
                specialtyAliases,
                name,
                limit + 1,
                offset);
        String sql =
                """
                with matches as (
                  select p.id,p.name,p.specialty,c.id clinic_id,
                """
                        + distance
                        + " distance_km "
                        + """
  from public_directory_providers p
  join public_directory_clinics c on c.provider_id=p.id
  where (? or not p.external)
    and position(lower(?) in lower(c.area || ' ' || c.address))>0
    and (?='' or c.governorate=?)
    and (? or lower(trim(p.specialty))=any(?::text[]))
    and position(lower(?) in lower(p.name))>0
), ranked as (
  select *,row_number() over(partition by id order by distance_km nulls last,clinic_id) rn,
    count(*) over(partition by id) clinic_count from matches
) select * from ranked where rn=1 order by distance_km nulls last,name,id limit ? offset ?
""";
        record Match(
                UUID id,
                String name,
                String specialty,
                UUID clinicId,
                int count,
                Double distance) {}
        var matches =
                jdbc.query(
                        sql,
                        (r, n) ->
                                new Match(
                                        r.getObject("id", UUID.class),
                                        r.getString("name"),
                                        r.getString("specialty"),
                                        r.getObject("clinic_id", UUID.class),
                                        r.getInt("clinic_count"),
                                        (Double) r.getObject("distance_km")),
                        args.toArray());
        var page = matches.stream().limit(limit).toList();
        var branches = clinics(page.stream().map(Match::id).toList(), area, governorate);
        List<Listing> found =
                page.stream()
                        .map(
                                match -> {
                                    var own = branches.getOrDefault(match.id(), List.of());
                                    return new Listing(
                                            match.id(),
                                            match.name(),
                                            match.specialty(),
                                            own.stream()
                                                    .filter(c -> c.id().equals(match.clinicId()))
                                                    .findFirst()
                                                    .orElseThrow(),
                                            match.count(),
                                            match.distance(),
                                            own);
                                })
                        .toList();
        return new DirectoryPage(found, matches.size() > limit);
    }

    /** Only explicitly selected public-source fields may enter the licensed export. */
    public List<Map<String, Object>> openData(UUID after, int limit) {
        return jdbc.queryForList(
                """
select l.id,p.name,p.specialty,l.source_id,l.source_url,l.source_updated_at,
       l.governorate,l.governorate_source,l.area,l.address,l.phone,l.latitude,l.longitude,l.raw_hours,l.raw_specialty,
       i.dataset_url,i.dataset_sha256,i.imported_at
from directory_locations l join directory_providers p on p.id=l.provider_id
join directory_imports i on i.id=l.import_id
where l.source='osm' and l.active and p.published and not p.suppressed
  and p.linked_doctor_user_id is null and p.claimed_at is null and l.id>?
order by l.id limit ?
""",
                after,
                limit);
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
