# Authenticated smart-box protocol

This is the implemented server contract. Firmware must implement and test it on the
actual device before release; the repository contains no firmware or dispensing logic.
All production calls require HTTPS. Never put a user's JWT, server key or database
credential in a box. Never log pairing tickets or device tokens.

## Provisioning and ownership

An operator privately calls `POST /api/admin/hardware-assets` with
`{"serial":"BOX-0001","slotCount":4}`. The response contains assetId, serial and
**deviceToken once**. Flash that opaque token into protected device storage. The
server stores only its SHA-256 hash. `POST /api/admin/hardware-assets/{id}/rotate`
with a reason returns a replacement token and immediately invalidates the old one.
`POST .../{id}/revoke` with a reason disables access. An operator can correct the
physical slot manifest with `POST /api/admin/hardware-assets/{id}/manifest` and `{slotCount,reason}`.

The box sends `Authorization: Bearer <deviceToken>` to `/api/hardware/**`. These
routes reject user JWTs. Provisioned devices support 1..64 physical positions. Legacy
hardware has no guessed slot count and must be provisioned/configured explicitly.
Legacy `POST /api/smart-boxes` records alone do not authenticate hardware.

On a deliberate physical pairing action, an unpaired box calls
`POST /api/hardware/pairing-ticket` with no body. It receives a 22-character ticket
and expiresAt. Display the raw ticket as a QR code or text. A new request replaces
the prior ticket. Never offer pairing remotely without a physical control in firmware.

A verified patient scans/enters it in the mobile app, which calls
`POST /api/device-pairing/claim` with `{ticket,deviceName}`. This atomically consumes
the ticket and binds the device to that account, returning assetId, boxId, serial,
pairingRevision and slotCount. Two concurrent claims have one winner. A ticket lasts
ten minutes and cannot steal an existing pairing. Owner-only
`GET /api/device-pairing/{boxId}` returns the current binding and physical slot count.

Only the verified owner can `DELETE /api/device-pairing/{boxId}`. Clear medication
before transferring the hardware. The old box record and clinical/log history remain
private to the previous patient. A new owner receives a new box record; binding
revision increments. A stale offline queue cannot write into the new owner's record.
Firmware must quarantine old-revision events for explicit review and must not change
their event IDs/revision to force acceptance. Deletion of an account removes its binding.

## Configuration and heartbeat

`POST /api/hardware/heartbeat` accepts optional firmwareVersion and wifiSsid. These
are telemetry, not credentials; never submit a Wi-Fi password. The response includes
paired, pairingRevision and serverTime. Send around every 30 seconds while connected;
online state expires after 90 seconds. Offline firmware must not assume a cached
binding remains valid after reconnecting.

`GET /api/hardware/config` returns paired, boxId, pairingRevision, serverTime,
compartments (`id,number,locked`) and upcoming doses
(`occurrenceId,compartmentId,scheduledAt`). It includes no patient identity, medication
name or diagnosis. Use occurrenceId, not local wall-clock time, to identify a dose.
The configuration covers the next 24 hours and recent pending doses. No automatic
expected doses are generated for as-needed schedules. Refresh after reconnecting and
before submitting queued events. An unpaired response has empty configuration lists.

Patients assign medications using `/api/box-compartments` and can retrieve one box's
assignments with `?boxId=<id>&limit=100`. Positions must be unique and within its
physical manifest. Medication must belong to that patient and an active, unexpired
course. Future prescribed courses may be loaded in advance; dose times still follow
the prescription. Medication assignment never dispenses or changes a prescribed dose.

## Events and explicit confirmations

`POST /api/hardware/events` accepts:

```json
{"eventId":"<uuid>","pairingRevision":1,"compartmentId":"<uuid>","type":"opened","occurredAt":"2026-10-18T09:00:00Z"}
```

Types are opened, closed, button_pressed and alert_triggered. The compartment must
belong to the current binding. Timestamps must be within seven days before server
receipt and five minutes after it. Persist eventId and the exact payload durably
before sending. Retry identical events after a network failure; an accepted retry
returns the original eventId, logId and receivedAt. Changed content returns 409.
Opening a lid updates telemetry only. It never marks medication as taken.

Only a deliberate human confirmation after taking medication should trigger
`POST /api/hardware/confirm-dose`:

```json
{"eventId":"<uuid>","pairingRevision":1,"compartmentId":"<uuid>","occurrenceId":"<uuid>","occurredAt":"2026-10-18T09:01:00Z"}
```

The server verifies the current owner/binding, physical slot, medication assignment,
occurrence and timing, then uses the same canonical idempotent confirmation path as
the mobile app. The record source is hardware. A competing mobile/device completion
has one winner; an identical retry returns its original result. Never infer ingestion
from a sensor event or automatically retry a conflict with a new event ID.

401 means invalid/revoked credentials; stop retrying until reprovisioned. 403 means
an invalid compartment/assignment; fetch configuration. 409 means a stale binding,
changed idempotency content or conflicting outcome; retain for review. 429 includes
Retry-After. Network/5xx failures can retry with bounded exponential backoff and jitter.
The API limits devices to 300 requests per minute and source IPs to 3000 per five
minutes. Queue at most seven days of events and do not discard unacknowledged clinical
confirmations silently. Physical firmware validation remains a release gate.
