Smart Medication App — API Hand-off
=================================

What this contains
- `openapi.yaml`: Minimal OpenAPI 3.0 spec for frontend integration (CRUD shapes and representative DTOs).

Base URL (local dev)
- http://localhost:8080

Auth
- Currently no authentication implemented. Plan: add JWT + role-based checks (doctors/patients/caregivers).

Key endpoints (CRUD pattern)
- `POST /users` — Create user (see `CreateUserRequest` schema in `openapi.yaml`)
- `GET /users` — List users
- `GET /users/{id}` — Get user by id
- `PUT /users/{id}` — Update user
- `DELETE /users/{id}` — Delete user

- The same CRUD shape is used across other resources (doctors, patients, caregivers, prescriptions, medications, medication-schedules, schedule-days, smart-boxes, box-compartments, box-logs, dose-records, notifications, adherence-reports, user-devices).

Date/time conventions
- Use ISO-8601 for TIMESTAMPTZ fields (e.g. `2026-09-27T14:30:00+02:00`).
- Use `YYYY-MM-DD` for DATE fields.
- Use `HH:MM:SS` for `scheduled_time` in medication schedules.

Enums and permitted values
- Where the DB enforces `CHECK` constraints, frontend must send allowed values:
  - `role`: `doctor`, `patient`, `caregiver`
  - `preferredLanguage`: `ar`, `en`
  - `gender`: `male`, `female`
  - `device_type`: `android`, `ios`
  - `status` fields have local enums (see `openapi.yaml` descriptions)

Error handling
- Standardized error body is not yet implemented. For now, non-2xx responses will be server-generated error pages or stack traces in dev.

Next recommended deliverables for frontend
1. Add authentication endpoints and sample JWT token responses.
2. Add pagination, filtering, and sorting query parameters for list endpoints.
3. Generate Postman collection with example requests and responses from this OpenAPI file.
4. Add CORS config and document allowed origins.

Contact
- Backend maintainer: Ahmed (project workspace)
