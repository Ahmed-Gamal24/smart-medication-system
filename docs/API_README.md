Smart Medication App — API Hand-off
=================================

What this contains
- `openapi.yaml`: Minimal OpenAPI 3.0 spec for frontend integration (auth, CRUD shapes, and representative DTOs).

Base URL (local dev)
- http://localhost:8080

Auth
- Authentication is implemented with JWT bearer tokens.
- Public endpoints: `/auth/register`, `/auth/login`, `/v3/api-docs/**`, `/swagger-ui/**`, `/swagger-ui.html`.
- Protected endpoints require `Authorization: Bearer <accessToken>`.
- Prescription write access is restricted to `ROLE_DOCTOR`.

Key endpoints
- `POST /auth/register` — Register a user and receive a JWT.
- `POST /auth/login` — Log in and receive a JWT.
- `GET /users` — List users (requires auth)
- `GET /users/{id}` — Get user by id (requires auth)
- `PUT /users/{id}` — Update user (requires auth)
- `DELETE /users/{id}` — Delete user (requires auth)
- `POST /users` — Create user (requires auth)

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
