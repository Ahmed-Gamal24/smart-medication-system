#!/bin/bash
set -euo pipefail
umask 077
cd /opt/dawak
exec 9>/run/dawak-backup.lock
flock -n 9 || exit 0
work=$(mktemp -d /opt/dawak/.backup-XXXXXXXX)
trap 'rm -rf "$work"' EXIT
name="$(date -u +%Y%m%dT%H%M%SZ)-$(cat /proc/sys/kernel/random/uuid).tar.age"
docker compose exec -T db pg_dump -U postgres -d smart_medication_prod \
    --format=custom --no-owner --no-acl >"$work/database.dump"
tar -cf "$work/recovery.tar" --exclude='ca-private/server.csr' \
    app.env db.env .env compose.yaml release.json Caddyfile ca.crt tls ca-private \
    -C "$work" database.dump
recipient=$(cat backup-recipient.txt)
age -r "$recipient" -o "$work/$name" "$work/recovery.tar"
account=$(python3 -c 'import json; print(json.load(open("release.json"))["storageAccount"])')
python3 backup_blob.py upload "$account" "$name" "$work/$name"
install -m 0600 "$work/$name" last-backup.tar.age
printf '%s\n' "$name" >last-backup-name.txt
echo 'Encrypted backup uploaded successfully.'
