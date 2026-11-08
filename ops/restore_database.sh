#!/usr/bin/env bash
set -euo pipefail
umask 077
: "${RESTORE_BACKUP_FILE:?Set the encrypted backup file to restore}"
: "${RESTORE_AGE_IDENTITY:?Set a private age identity file outside the checkout}"
: "${PGSERVICE:?Configure the NEW EMPTY restore database in a private PGSERVICEFILE}"
command -v psql >/dev/null
command -v pg_restore >/dev/null
command -v age >/dev/null
existing_tables="$(psql -X -v ON_ERROR_STOP=1 -Atc "select count(*) from information_schema.tables where table_schema not in ('pg_catalog','information_schema')")"
if [[ "$existing_tables" != '0' ]]; then
  printf '%s\n' 'Restore refused: the target database must be empty.' >&2
  exit 1
fi
age --decrypt --identity "$RESTORE_AGE_IDENTITY" "$RESTORE_BACKUP_FILE" | pg_restore --dbname "service=$PGSERVICE" --exit-on-error --single-transaction --no-owner --no-acl
printf '%s\n' 'Restore completed. Validate Flyway history, clinical records, keys and login before switching traffic.'
