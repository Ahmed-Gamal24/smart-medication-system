#!/usr/bin/env bash
set -euo pipefail
umask 077
: "${BACKUP_OUTPUT_DIR:?Set a private backup directory outside the checkout}"
: "${BACKUP_AGE_RECIPIENT:?Set the public age encryption recipient}"
: "${PGSERVICE:?Configure a PostgreSQL backup service in a private PGSERVICEFILE}"
command -v pg_dump >/dev/null
command -v age >/dev/null
mkdir -p -- "$BACKUP_OUTPUT_DIR"
backup_path="$BACKUP_OUTPUT_DIR/smart-medication-$(date -u +%Y%m%dT%H%M%SZ).dump.age"
partial_path="$backup_path.partial"
if [[ -e "$backup_path" || -e "$partial_path" ]]; then
  printf '%s\n' 'A backup with this timestamp already exists.' >&2
  exit 1
fi
lock_path="$BACKUP_OUTPUT_DIR/.smart-medication-backup.lock"
if ! mkdir -- "$lock_path"; then
  printf '%s\n' 'A backup lock exists; inspect the other job before retrying.' >&2
  exit 1
fi
trap 'rm -f -- "$partial_path"; rmdir -- "$lock_path"' EXIT
pg_dump --format=custom --no-owner --no-acl | age --encrypt --recipient "$BACKUP_AGE_RECIPIENT" --output "$partial_path"
mv -- "$partial_path" "$backup_path"
printf 'Encrypted backup created: %s\n' "$backup_path"
