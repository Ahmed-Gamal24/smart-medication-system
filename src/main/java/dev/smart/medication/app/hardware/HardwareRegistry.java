package dev.smart.medication.app.hardware;

import dev.smart.medication.app.auth.security.*;
import dev.smart.medication.app.auth.session.SessionService;
import dev.smart.medication.app.common.AuditService;
import dev.smart.medication.app.doses.DosePlanner;
import dev.smart.medication.app.smartbox.entity.SmartBox;
import dev.smart.medication.app.smartbox.repository.SmartBoxRepository;
import dev.smart.medication.app.user.repository.UserRepository;

import jakarta.validation.constraints.*;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import tools.jackson.databind.json.JsonMapper;

import java.security.SecureRandom;
import java.time.*;
import java.util.*;

@Service
public class HardwareRegistry {
    public record Provision(
            @NotBlank @Pattern(regexp = "[A-Za-z0-9][A-Za-z0-9._:-]{2,95}") String serial,
            @NotNull @Min(1) @Max(64) Integer slotCount) {}

    public record Manifest(
            @NotNull @Min(1) @Max(64) Integer slotCount,
            @NotBlank @Size(max = 1000) String reason) {}

    public record Reason(@NotBlank @Size(max = 1000) String reason) {}

    public record Credential(UUID assetId, String serial, String deviceToken) {
        @Override
        public String toString() {
            return "HardwareCredential[REDACTED]";
        }
    }

    public record Ticket(String ticket, OffsetDateTime expiresAt) {
        @Override
        public String toString() {
            return "PairingTicket[REDACTED]";
        }
    }

    public record Claim(
            @NotBlank @Pattern(regexp = "[A-Za-z0-9_-]{22}") String ticket,
            @Size(max = 255) String deviceName) {
        @Override
        public String toString() {
            return "PairingClaim[REDACTED]";
        }
    }

    public record Paired(
            UUID assetId, UUID boxId, String serial, long pairingRevision, int slotCount) {}

    public record Heartbeat(
            @Size(max = 255) String firmwareVersion, @Size(max = 255) String wifiSsid) {}

    public record Event(
            @NotNull UUID eventId,
            @Min(1) long pairingRevision,
            @NotNull UUID compartmentId,
            @NotBlank @Pattern(regexp = "opened|closed|button_pressed|alert_triggered") String type,
            @NotNull OffsetDateTime occurredAt) {}

    public record ConfirmDose(
            @NotNull UUID eventId,
            @Min(1) long pairingRevision,
            @NotNull UUID compartmentId,
            @NotNull UUID occurrenceId,
            @NotNull OffsetDateTime occurredAt) {
        @Override
        public String toString() {
            return "HardwareDoseConfirmation[REDACTED]";
        }
    }

    public record Acknowledged(UUID eventId, UUID logId, OffsetDateTime receivedAt) {}

    public record Compartment(UUID id, int number, boolean locked) {}

    public record Due(UUID occurrenceId, UUID compartmentId, OffsetDateTime scheduledAt) {}

    public record Configuration(
            boolean paired,
            UUID boxId,
            long pairingRevision,
            OffsetDateTime serverTime,
            List<Compartment> compartments,
            List<Due> doses) {
        @Override
        public String toString() {
            return "HardwareConfiguration[REDACTED]";
        }
    }

    record Asset(
            UUID id,
            String serial,
            String hash,
            long version,
            boolean active,
            UUID box,
            long revision,
            String ticket,
            OffsetDateTime expires,
            OffsetDateTime seen,
            int slots) {}

    private final JdbcTemplate jdbc;
    private final CurrentUser current;
    private final UserRepository users;
    private final SmartBoxRepository boxes;
    private final DosePlanner planner;
    private final dev.smart.medication.app.doses.DoseOccurrences doses;
    private final AuditService audit;
    private final JsonMapper json;
    private final Clock clock;
    private final SecureRandom random = new SecureRandom();

    public HardwareRegistry(
            JdbcTemplate jdbc,
            CurrentUser current,
            UserRepository users,
            SmartBoxRepository boxes,
            DosePlanner planner,
            AuditService audit,
            JsonMapper json,
            Clock clock,
            dev.smart.medication.app.doses.DoseOccurrences doses) {
        this.jdbc = jdbc;
        this.current = current;
        this.users = users;
        this.boxes = boxes;
        this.planner = planner;
        this.audit = audit;
        this.json = json;
        this.clock = clock;
        this.doses = doses;
    }

    @Transactional
    public Credential provision(Provision request) {
        current.requireRole("admin");
        UUID id = UUID.randomUUID();
        String token = "box_" + secret(32);
        jdbc.update(
                "insert into hardware_assets(id,serial,token_hash,slot_count) values(?,?,?,?)",
                id,
                request.serial(),
                SessionService.hash(token),
                request.slotCount());
        audit.record(
                "HARDWARE_PROVISIONED",
                current.id(),
                null,
                Map.of("assetId", id, "serial", request.serial()));
        return new Credential(id, request.serial(), token);
    }

    @Transactional
    public Credential rotate(UUID id, Reason reason) {
        current.requireRole("admin");
        Asset asset = asset(id, true);
        String token = "box_" + secret(32);
        jdbc.update(
                "update hardware_assets set"
                    + " token_hash=?,token_version=token_version+1,is_active=true,pairing_ticket_hash=null,pairing_expires_at=null"
                    + " where id=?",
                SessionService.hash(token),
                id);
        audit.record(
                "HARDWARE_CREDENTIAL_ROTATED",
                current.id(),
                null,
                Map.of("assetId", id, "reason", reason.reason()));
        return new Credential(id, asset.serial(), token);
    }

    @Transactional
    public void revoke(UUID id, Reason reason) {
        current.requireRole("admin");
        Asset snapshot = asset(id, false);
        if (snapshot.box() != null) {
            var owners =
                    jdbc.query(
                            "select patient_id from smart_boxes where id=?",
                            (row, n) -> row.getObject(1, UUID.class),
                            snapshot.box());
            if (!owners.isEmpty())
                jdbc.query(
                        "select id from users where id=? for key share",
                        (row, n) -> row.getObject(1, UUID.class),
                        owners.getFirst());
        }
        Asset asset = asset(id, true);
        if (!Objects.equals(snapshot.box(), asset.box()))
            throw conflict("Pairing changed; retry the revocation");
        jdbc.update(
                "update hardware_assets set"
                    + " is_active=false,token_version=token_version+1,pairing_ticket_hash=null,pairing_expires_at=null"
                    + " where id=?",
                id);
        if (asset.box() != null)
            jdbc.update("update smart_boxes set is_online=false where id=?", asset.box());
        audit.record(
                "HARDWARE_CREDENTIAL_REVOKED",
                current.id(),
                null,
                Map.of("assetId", id, "reason", reason.reason()));
    }

    @Transactional
    public void manifest(UUID id, Manifest request) {
        current.requireRole("admin");
        Asset asset = asset(id, true);
        if (asset.box() != null
                && Boolean.TRUE.equals(
                        jdbc.queryForObject(
                                "select exists(select 1 from box_compartments where box_id=? and"
                                    + " compartment_number>?)",
                                Boolean.class,
                                asset.box(),
                                request.slotCount())))
            throw conflict(
                    "Resolve compartment assignments outside the proposed physical slot count"
                        + " first");
        jdbc.update("update hardware_assets set slot_count=? where id=?", request.slotCount(), id);
        audit.record(
                "HARDWARE_MANIFEST_SET",
                current.id(),
                null,
                Map.of(
                        "assetId",
                        id,
                        "slotCount",
                        request.slotCount(),
                        "reason",
                        request.reason()));
    }

    public Optional<DevicePrincipal> authenticate(String token) {
        return jdbc
                .query(
                        """
                        select a.id,a.token_version,a.paired_box_id,b.patient_id from hardware_assets a
                          left join smart_boxes b on b.id=a.paired_box_id where a.token_hash=? and a.is_active
                        """,
                        (row, n) ->
                                new DevicePrincipal(
                                        row.getObject(1, UUID.class),
                                        row.getLong(2),
                                        row.getObject(3, UUID.class),
                                        row.getObject(4, UUID.class)),
                        SessionService.hash(token))
                .stream()
                .findFirst();
    }

    @Transactional
    public Ticket ticket() {
        Asset asset = deviceAsset();
        if (asset.slots() < 1)
            throw conflict("An operator must configure the physical slot count before pairing");
        if (asset.box() != null)
            throw conflict(
                    "Unpair the device through the owner's account before requesting a new ticket");
        String ticket = secret(16);
        OffsetDateTime expiry = now().plusMinutes(10);
        jdbc.update(
                "update hardware_assets set"
                    + " pairing_ticket_hash=?,pairing_expires_at=?,last_seen_at=? where id=?",
                SessionService.hash(ticket),
                expiry,
                now(),
                asset.id());
        return new Ticket(ticket, expiry);
    }

    @Transactional
    public Paired claim(Claim request) {
        current.requireRole("patient");
        current.requireVerifiedEmail();
        users.findLockedById(current.id()).orElseThrow(AccessPolicy::notFound);
        String hash = SessionService.hash(request.ticket());
        var ids =
                jdbc.query(
                        "select id from hardware_assets where pairing_ticket_hash=?",
                        (row, n) -> row.getObject(1, UUID.class),
                        hash);
        if (ids.isEmpty()) throw invalidTicket();
        Asset asset = asset(ids.getFirst(), true);
        if (asset.slots() < 1) throw conflict("The physical slot count has not been configured");
        if (!asset.active()
                || asset.box() != null
                || !hash.equals(asset.ticket())
                || asset.expires() == null
                || !asset.expires().isAfter(now())) throw invalidTicket();
        var existing = boxes.findByDeviceSerialNumber(asset.serial());
        SmartBox box = existing.orElseGet(SmartBox::new);
        if (existing.isPresent() && !current.id().equals(box.getPatientId()))
            throw conflict(
                    "An older registration needs operator review before this device can be paired");
        if (existing.isPresent()
                && Boolean.TRUE.equals(
                        jdbc.queryForObject(
                                "select exists(select 1 from box_compartments where box_id=? and"
                                    + " compartment_number>?)",
                                Boolean.class,
                                box.getId(),
                                asset.slots())))
            throw conflict("Correct unsupported legacy compartment positions before pairing");
        box.setPatientId(current.id());
        box.setDeviceSerialNumber(asset.serial());
        box.setDeviceName(request.deviceName());
        box.setPaired(true);
        box.setOnline(asset.seen() != null && asset.seen().isAfter(now().minusSeconds(90)));
        box.setLastSeenAt(asset.seen());
        box = boxes.saveAndFlush(box);
        jdbc.update(
                "update hardware_assets set"
                    + " paired_box_id=?,pairing_revision=pairing_revision+1,pairing_ticket_hash=null,pairing_expires_at=null"
                    + " where id=?",
                box.getId(),
                asset.id());
        audit.record(
                "HARDWARE_PAIRED",
                current.id(),
                current.id(),
                Map.of("assetId", asset.id(), "boxId", box.getId()));
        return new Paired(
                asset.id(), box.getId(), asset.serial(), asset.revision() + 1, asset.slots());
    }

    public Paired pairing(UUID boxId) {
        current.requireRole("patient");
        SmartBox box = boxes.findById(boxId).orElseThrow(AccessPolicy::notFound);
        current.requireSelf(box.getPatientId());
        return jdbc
                .query(
                        "select * from hardware_assets where paired_box_id=?",
                        (row, n) ->
                                new Paired(
                                        row.getObject("id", UUID.class),
                                        boxId,
                                        row.getString("serial"),
                                        row.getLong("pairing_revision"),
                                        row.getInt("slot_count")),
                        boxId)
                .stream()
                .findFirst()
                .orElseThrow(AccessPolicy::notFound);
    }

    @Transactional
    public void unpair(UUID boxId) {
        current.requireRole("patient");
        current.requireVerifiedEmail();
        users.findLockedById(current.id()).orElseThrow(AccessPolicy::notFound);
        SmartBox box = boxes.findById(boxId).orElseThrow(AccessPolicy::notFound);
        current.requireSelf(box.getPatientId());
        var ids =
                jdbc.query(
                        "select id from hardware_assets where paired_box_id=? for update",
                        (row, n) -> row.getObject(1, UUID.class),
                        boxId);
        if (ids.isEmpty()) throw conflict("This box has no authenticated pairing");
        jdbc.update("update hardware_assets set paired_box_id=null where id=?", ids.getFirst());
        jdbc.update(
                """
                update smart_boxes set previous_serial=coalesce(previous_serial,device_serial_number),
                  device_name=case when device_name is null or trim(device_name)='' then device_serial_number else device_name end,
                  device_serial_number=?,device_serial=?,is_paired=false,is_online=false,wifi_ssid=null where id=?
                """,
                "retired-" + boxId,
                "retired-" + boxId,
                boxId);
        audit.record(
                "HARDWARE_UNPAIRED",
                current.id(),
                current.id(),
                Map.of("assetId", ids.getFirst(), "boxId", boxId));
    }

    @Transactional
    public Map<String, Object> heartbeat(Heartbeat request) {
        Asset asset = deviceAsset();
        touch(asset, request);
        return Map.of(
                "paired",
                asset.box() != null,
                "pairingRevision",
                asset.revision(),
                "serverTime",
                now());
    }

    @Transactional
    public Configuration configuration() {
        Asset asset = deviceAsset();
        touch(asset, new Heartbeat(null, null));
        if (asset.slots() < 1) throw conflict("The physical slot count has not been configured");
        if (asset.box() == null)
            return new Configuration(false, null, asset.revision(), now(), List.of(), List.of());
        UUID patient =
                jdbc.queryForObject(
                        "select patient_id from smart_boxes where id=?", UUID.class, asset.box());
        LocalDate today = LocalDate.now(clock.withZone(planner.timezone(patient)));
        planner.plan(patient, today, today.plusDays(1));
        var compartments =
                jdbc.query(
                        "select id,compartment_number,is_locked from box_compartments where"
                            + " box_id=? and compartment_number<=? order by compartment_number,id"
                            + " limit 100",
                        (row, n) ->
                                new Compartment(
                                        row.getObject(1, UUID.class),
                                        row.getInt(2),
                                        row.getBoolean(3)),
                        asset.box(),
                        asset.slots());
        var doses =
                jdbc.query(
                        """
                        select o.id,c.id,o.scheduled_at from dose_occurrences o join box_compartments c on c.medication_id=o.medication_id
                          join medications m on m.id=o.medication_id and m.is_active
                          join prescriptions p on p.id=o.prescription_id and p.status='active'
                          join medication_schedules s on s.id=o.schedule_id and s.is_active
                        where c.box_id=? and o.patient_id=? and o.status='pending' and o.scheduled_at between ? and ?
                        order by o.scheduled_at,c.compartment_number limit 200
                        """,
                        (row, n) ->
                                new Due(
                                        row.getObject(1, UUID.class),
                                        row.getObject(2, UUID.class),
                                        row.getObject(3, OffsetDateTime.class)),
                        asset.box(),
                        patient,
                        now().minusHours(1),
                        now().plusHours(24));
        return new Configuration(true, asset.box(), asset.revision(), now(), compartments, doses);
    }

    @Transactional
    public Acknowledged event(Event request) {
        Asset asset = deviceAsset();
        requirePairing(asset, request.pairingRevision());
        String hash = SessionService.hash(json.writeValueAsString(request));
        var old =
                jdbc.query(
                        "select * from hardware_events where asset_id=? and event_id=?",
                        (row, n) -> {
                            if (!asset.box().equals(row.getObject("box_id", UUID.class))
                                    || !hash.equals(row.getString("request_hash")))
                                throw conflict(
                                        "This hardware event ID was used with different content or"
                                            + " ownership");
                            return new Acknowledged(
                                    request.eventId(),
                                    row.getObject("log_id", UUID.class),
                                    row.getObject("received_at", OffsetDateTime.class));
                        },
                        asset.id(),
                        request.eventId());
        if (!old.isEmpty()) {
            touch(asset, new Heartbeat(null, null));
            return old.getFirst();
        }
        boolean compartment =
                Boolean.TRUE.equals(
                        jdbc.queryForObject(
                                "select exists(select 1 from box_compartments where id=? and"
                                    + " box_id=? and compartment_number<=?)",
                                Boolean.class,
                                request.compartmentId(),
                                asset.box(),
                                asset.slots()));
        if (!compartment)
            throw new org.springframework.security.access.AccessDeniedException(
                    "Compartment does not belong to this paired device");
        if (request.occurredAt().isBefore(now().minusDays(7))
                || request.occurredAt().isAfter(now().plusMinutes(5)))
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Hardware timestamps must be within the seven-day synchronization window");
        UUID log = UUID.randomUUID();
        OffsetDateTime received = now();
        jdbc.update(
                "insert into"
                    + " box_logs(id,compartment_id,event_type,triggered_by,event_time,synced_at)"
                    + " values(?,?,?,'hardware',?,?)",
                log,
                request.compartmentId(),
                request.type(),
                request.occurredAt(),
                received);
        if ("opened".equals(request.type()))
            jdbc.update(
                    "update box_compartments set last_opened_at=greatest(last_opened_at,?) where"
                        + " id=?",
                    request.occurredAt(),
                    request.compartmentId());
        jdbc.update(
                "insert into"
                    + " hardware_events(asset_id,event_id,box_id,request_hash,log_id,received_at)"
                    + " values(?,?,?,?,?,?)",
                asset.id(),
                request.eventId(),
                asset.box(),
                hash,
                log,
                received);
        touch(asset, new Heartbeat(null, null));
        return new Acknowledged(request.eventId(), log, received);
    }

    @Transactional
    public dev.smart.medication.app.doses.DoseOccurrences.Occurrence confirmDose(
            ConfirmDose request) {
        Asset asset = deviceAsset();
        requirePairing(asset, request.pairingRevision());
        boolean physical =
                Boolean.TRUE.equals(
                        jdbc.queryForObject(
                                "select exists(select 1 from box_compartments where id=? and"
                                    + " box_id=? and compartment_number<=?)",
                                Boolean.class,
                                request.compartmentId(),
                                asset.box(),
                                asset.slots()));
        CurrentUser.require(physical);
        if (request.occurredAt().isBefore(now().minusDays(7))
                || request.occurredAt().isAfter(now().plusMinutes(5)))
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Hardware confirmation time is outside the synchronization window");
        var response =
                doses.confirmHardware(
                        request.occurrenceId(),
                        new dev.smart.medication.app.doses.DoseOccurrences.Confirm(
                                request.eventId(), "taken", request.occurredAt(), null),
                        request.compartmentId());
        touch(asset, new Heartbeat(null, null));
        return response;
    }

    Asset deviceAsset() {
        var authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null
                || !(authentication.getPrincipal() instanceof DevicePrincipal principal))
            throw new org.springframework.security.authentication.BadCredentialsException(
                    "Device authentication required");
        if (principal.patientId() != null) {
            var owner =
                    jdbc.query(
                            "select id from users where id=? and is_active and email_verified for"
                                + " key share",
                            (row, n) -> row.getObject(1, UUID.class),
                            principal.patientId());
            if (owner.isEmpty())
                throw new org.springframework.security.authentication.BadCredentialsException(
                        "The paired account is unavailable");
        }
        Asset asset = asset(principal.assetId(), true);
        if (!asset.active() || asset.version() != principal.tokenVersion())
            throw new org.springframework.security.authentication.BadCredentialsException(
                    "Device credential revoked");
        if (!Objects.equals(asset.box(), principal.boxId()))
            throw conflict("Pairing changed; fetch configuration again");
        return asset;
    }

    void requirePairing(Asset asset, long revision) {
        if (asset.box() == null || asset.revision() != revision)
            throw conflict(
                    "The device pairing changed; reconcile its offline queue before retrying");
    }

    private void touch(Asset asset, Heartbeat heartbeat) {
        jdbc.update(
                "update hardware_assets set"
                    + " last_seen_at=?,firmware_version=coalesce(?,firmware_version),wifi_ssid=coalesce(?,wifi_ssid)"
                    + " where id=?",
                now(),
                heartbeat.firmwareVersion(),
                asset.box() == null ? null : heartbeat.wifiSsid(),
                asset.id());
        if (asset.box() != null)
            jdbc.update(
                    "update smart_boxes set"
                        + " is_online=true,last_seen_at=?,last_sync=?,firmware_version=coalesce(?,firmware_version),wifi_ssid=coalesce(?,wifi_ssid)"
                        + " where id=?",
                    now(),
                    now(),
                    heartbeat.firmwareVersion(),
                    heartbeat.wifiSsid(),
                    asset.box());
    }

    private Asset asset(UUID id, boolean lock) {
        return jdbc
                .query(
                        "select * from hardware_assets where id=?" + (lock ? " for update" : ""),
                        (row, n) ->
                                new Asset(
                                        row.getObject("id", UUID.class),
                                        row.getString("serial"),
                                        row.getString("token_hash"),
                                        row.getLong("token_version"),
                                        row.getBoolean("is_active"),
                                        row.getObject("paired_box_id", UUID.class),
                                        row.getLong("pairing_revision"),
                                        row.getString("pairing_ticket_hash"),
                                        row.getObject("pairing_expires_at", OffsetDateTime.class),
                                        row.getObject("last_seen_at", OffsetDateTime.class),
                                        row.getInt("slot_count")),
                        id)
                .stream()
                .findFirst()
                .orElseThrow(AccessPolicy::notFound);
    }

    private String secret(int bytes) {
        byte[] value = new byte[bytes];
        random.nextBytes(value);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(value);
    }

    private OffsetDateTime now() {
        return clock.instant()
                .atOffset(ZoneOffset.UTC)
                .truncatedTo(java.time.temporal.ChronoUnit.MICROS);
    }

    private ResponseStatusException invalidTicket() {
        return new ResponseStatusException(
                HttpStatus.BAD_REQUEST, "Invalid or expired pairing ticket");
    }

    private ResponseStatusException conflict(String message) {
        return new ResponseStatusException(HttpStatus.CONFLICT, message);
    }
}
