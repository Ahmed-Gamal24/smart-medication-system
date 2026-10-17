-- Run once as the database cluster administrator against an empty deployment.
-- Provide psql variables migration_password and runtime_password from a secret manager.
-- This file intentionally fails if these roles/database already exist.
\set ON_ERROR_STOP on
CREATE ROLE medication_migrator LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION PASSWORD :'migration_password';
CREATE ROLE medication_runtime LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION PASSWORD :'runtime_password';
CREATE DATABASE smart_medication_prod OWNER medication_migrator;
REVOKE ALL ON DATABASE smart_medication_prod FROM PUBLIC;
GRANT CONNECT ON DATABASE smart_medication_prod TO medication_runtime;
\connect smart_medication_prod
ALTER SCHEMA public OWNER TO medication_migrator;
REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO medication_runtime;
-- Flyway connects as the owner and grants table DML to the runtime role after migration.
-- The runtime role cannot create schema objects or edit Flyway history/audit records.
