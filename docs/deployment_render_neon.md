# Render and Neon Deployment Handoff

## Render service

1. Push this repository to GitHub and create a Render Web Service from it.
2. Select the Docker runtime. Render will build using the repository's `Dockerfile`.
3. Add the environment variables listed below in the Render service settings.
4. Deploy and review the service logs for database migration and Spring startup errors.

## Required Render environment variables

| Variable | Value |
| --- | --- |
| `SPRING_DATASOURCE_URL` | `jdbc:postgresql://<Neon-host>/<database>?sslmode=require` |
| `SPRING_DATASOURCE_USERNAME` | The Neon database username |
| `SPRING_DATASOURCE_PASSWORD` | The Neon database password |
| `JWT_SECRET` | A unique random secret with at least 32 characters |

Render supplies `PORT`; the application uses it automatically. Never commit database credentials or `JWT_SECRET` to the repository.

## Neon connection details

In Neon, copy the host, database name, username, and password from the project's connection details. Use the host and database name to form the JDBC URL above; keep the username and password in their separate Render variables. Keep `sslmode=require` in the URL.

## Database initialization blocker

Do not deploy against a new, empty Neon database yet. The current Flyway migrations are compatibility fixes, not a complete initial schema: V1 creates/repairs `smart_boxes`, while V2 alters `notifications` and therefore requires that table to exist first. The SQL schema file also needs to be reconciled with all JPA entity columns before it can serve as a bootstrap schema.

Before the first deployment, create and test a complete initial-schema migration (or a corrected bootstrap schema with a deliberate Flyway baseline). Keep the existing V1 and V2 files unchanged if they have already run on another database. Test startup against an empty PostgreSQL database and confirm Hibernate's `ddl-auto=validate` succeeds before connecting Render to Neon.

## Local development

The application defaults to `localhost:5432/smart_medication`. Set `SPRING_DATASOURCE_PASSWORD` in your local shell if your local PostgreSQL account requires a password. Local development should use its own database; do not expose the local PostgreSQL server publicly.

If a real database password was previously committed to Git, rotate it before deployment. Removing it from the current working tree does not remove it from Git history.