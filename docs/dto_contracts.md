DTO Contracts (frozen)
======================

Overview
- This document lists the request DTOs and their required fields (frontend contract). All date/time fields use ISO-8601. UUIDs are strings.

Auth contracts

`CreateUserRequest` for registration (`POST /auth/register`)
- `fullName` (string) — required
- `password` (string) — required, 8–72 chars
- `email` (string, email) — required
- `phone` (string) — optional
- `role` (string) — required, one of `doctor`, `patient`, `caregiver`
- `preferredLanguage` (string) — required, `ar` or `en`
- `profilePictureUrl` (string, uri) — optional
- `isActive` (boolean) — optional, default `true`

`LoginRequest` (`POST /auth/login`)
- `email` (string, email) — required
- `password` (string) — required

`AuthResponse`
- `accessToken` (string) — JWT bearer token
- `tokenType` (string) — always `Bearer`
- `expiresIn` (integer) — seconds until token expiry
- `userId` (uuid) — user id
- `role` (string) — user role

`CreateUserRequest` (POST /users)
- `fullName` (string) — required
- `password` (string) — required, 8–72 chars
- `email` (string, email) — required
- `phone` (string) — optional
- `role` (string) — required, one of `doctor`, `patient`, `caregiver`
- `preferredLanguage` (string) — required, `ar` or `en`
- `profilePictureUrl` (string, uri) — optional
- `isActive` (boolean) — optional, default `true`

`CreatePrescriptionRequest` (POST /prescriptions)
- `doctorId` (uuid) — required
- `patientId` (uuid) — required
- `diagnosis` (string) — optional
- `notes` (string) — optional
- `startDate` (date, YYYY-MM-DD) — required
- `endDate` (date) — optional
- `status` (string) — optional, default `active`

`CreateMedicationRequest` (POST /medications)
- `prescriptionId` (uuid) — required
- `drugName` (string) — required
- `dosage` (string) — required
- `unit` (string) — optional (`mg`, `ml`, `tablet`, `drop`)
- `withFood` (boolean) — optional, default `false`
- `mealTiming` (string) — optional (`before`, `after`, `with`, `any`)
- `instructions` (string) — optional
- `totalDays` (int) — optional, must be > 0 if present
- `refillReminderDays` (int) — optional, default `3`
- `isActive` (boolean) — optional, default `true`

`CreateSmartBoxRequest` (POST /api/smart-boxes)
- `patientId` (uuid) — required
- `deviceSerialNumber` (string) — required
- `deviceName` (string) — optional
- `firmwareVersion` (string) — optional
- `wifiSsid` (string) — optional
- `isOnline` (boolean) — optional, default `false`
- `lastSeenAt` (datetime, ISO-8601) — optional
- `registeredAt` (datetime, ISO-8601) — optional

`CreateBoxCompartmentRequest` (POST /api/box-compartments)
- `boxId` (uuid) — required
- `medicationId` (uuid) — required
- `compartmentNumber` (int) — required
- `locked` (boolean) — optional, default `false`
- `lastOpenedAt` (datetime, ISO-8601) — optional

`CreateBoxLogRequest` (POST /api/box-logs)
- `compartmentId` (uuid) — required
- `eventType` (string) — required (e.g., `open`, `close`, `sync`)
- `triggeredBy` (string) — optional (device id or user id)
- `eventTime` (datetime, ISO-8601) — optional
- `syncedAt` (datetime, ISO-8601) — optional

`CreateMedicationScheduleRequest` (POST /medication-schedules)
- `medicationId` (uuid) — required
- `scheduledTime` (time hh:mm:ss) — required (server expects `HH:MM:SS` to map to `java.sql.Time`)
- `frequency` (string) — required (cron-like or `daily`, `weekly`, `custom`)
- `isActive` (boolean) — optional, default `true`

`CreateDoseRecordRequest` (POST /api/dose-records)
- `medicationId` (uuid) — required
- `patientId` (uuid) — required
- `scheduleId` (uuid) — optional
- `compartmentId` (uuid) — optional
- `scheduledAt` (datetime, ISO-8601) — optional
- `takenAt` (datetime, ISO-8601) — optional
- `status` (string) — optional (`scheduled`, `taken`, `missed`, `skipped`)
- `confirmedBy` (uuid) — optional
- `notes` (string) — optional

`CreateNotificationRequest` (POST /api/notifications)
- `userId` (uuid) — required
- `doseRecordId` (uuid) — optional
- `type` (string) — required (e.g., `reminder`, `alert`, `info`)
- `title` (string) — required
- `body` (string) — required
- `read` (boolean) — optional, default `false`
- `readAt` (datetime, ISO-8601) — optional

`CreateAdherenceReportRequest` (POST /api/adherence-reports)
- `patientId` (uuid) — required
- `prescriptionId` (uuid) — required
- `reportDate` (date) — required
- `adherencePercentage` (number) — required (0-100)
- `aiInsights` (string) — optional

Notes (continued)
- Use ISO-8601 for all date/time fields with timezone offset where applicable (e.g., `2024-01-02T15:04:05+03:00`).
- For endpoints that accept `time` only (medication schedules), the current server expects a string like `08:00:00` which is converted to `java.sql.Time`.
- UUID fields are represented as strings in JSON (e.g. `"3fa85f64-5717-4562-b3fc-2c963f66afa6"`).

Notes
- Server-side validation is implemented with Jakarta Bean Validation annotations on the DTOs. Controllers expect valid payloads and will return 400 responses for invalid payloads.
- If you need stricter or different rules for certain endpoints (e.g. partial updates), tell me and I will add separate DTOs.
 
Change log:
- 2026-09-27: Frozen DTO contracts and added `docs/openapi.yaml` components.
