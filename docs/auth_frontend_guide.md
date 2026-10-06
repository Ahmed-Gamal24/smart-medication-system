Smart Medication App — Auth Frontend Guide
=========================================

Overview
- The backend exposes JWT-based auth under `/auth`.
- Register and login both return an `accessToken` and the client must send it as a Bearer token on all protected API requests.
- Protected routes include user management and most business endpoints; public routes are limited to `/auth/**`, Swagger, and docs endpoints.

Auth endpoints

1) Register
- Method: `POST /auth/register`
- Body:

```json
{
  "fullName": "Jane Doe",
  "password": "SecurePass123",
  "email": "jane@example.com",
  "role": "patient",
  "preferredLanguage": "en"
}
```

- Success response (201):

```json
{
  "accessToken": "eyJhbGciOiJIUzI1NiJ9...",
  "tokenType": "Bearer",
  "expiresIn": 43200,
  "userId": "3fa85f64-5717-4562-b3fc-2c963f66afa6",
  "role": "patient"
}
```

2) Login
- Method: `POST /auth/login`
- Body:

```json
{
  "email": "jane@example.com",
  "password": "SecurePass123"
}
```

- Success response (200):

```json
{
  "accessToken": "eyJhbGciOiJIUzI1NiJ9...",
  "tokenType": "Bearer",
  "expiresIn": 43200,
  "userId": "3fa85f64-5717-4562-b3fc-2c963f66afa6",
  "role": "patient"
}
```

Protected requests
- Add the header:

```http
Authorization: Bearer <accessToken>
```

Example:

```bash
curl -H "Authorization: Bearer <accessToken>" http://localhost:8080/users
```

Role-based rules
- `/prescriptions` and `/prescriptions/**` require `ROLE_DOCTOR`.
- Other endpoints are authenticated but not yet fully role-split beyond the prescription restriction.
- Frontend should store the JWT in memory or a secure storage layer and reattach it to each authenticated request.

Validation rules
- `fullName`: required
- `password`: required, 8–72 chars
- `email`: required, valid email
- `role`: one of `doctor`, `patient`, `caregiver`
- `preferredLanguage`: `ar` or `en`

Security note
- The backend currently uses BCrypt hashing for stored passwords and JWT bearer validation with Spring Security.
- In production, set a strong value in `JWT_SECRET` instead of the local default string.

