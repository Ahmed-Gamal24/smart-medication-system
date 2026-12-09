#!/bin/bash
# Runs as root on a fresh host. Secrets arrive as mode-0600 files, never command arguments.
set -euo pipefail
umask 077
cd /opt/dawak

if [ ! -f tls/server.key ]; then
    install -d -m 0700 tls ca-private
    openssl req -x509 -newkey rsa:3072 -nodes -days 3650 \
        -keyout ca-private/ca.key -out ca.crt -subj '/CN=Dawak internal database CA' 2>/dev/null
    openssl req -newkey rsa:3072 -nodes -keyout tls/server.key \
        -out ca-private/server.csr -subj '/CN=db' 2>/dev/null
    cat >ca-private/server.ext <<'EOF'
subjectAltName=DNS:db
extendedKeyUsage=serverAuth
keyUsage=digitalSignature,keyEncipherment
EOF
    openssl x509 -req -in ca-private/server.csr -CA ca.crt -CAkey ca-private/ca.key \
        -CAcreateserial -days 825 -out tls/server.crt -extfile ca-private/server.ext 2>/dev/null
    # The official image owns its unprivileged postgres account at this UID.
    pg_uid=$(docker run --rm "$(python3 -c 'import json; print(json.load(open("release.json"))["postgresImage"])')" id -u postgres)
    pg_gid=$(docker run --rm "$(python3 -c 'import json; print(json.load(open("release.json"))["postgresImage"])')" id -g postgres)
    chown "$pg_uid:$pg_gid" tls tls/server.key tls/server.crt
    chmod 0700 tls
    chmod 0600 tls/server.key
    chmod 0644 ca.crt tls/server.crt
fi

docker compose up -d --wait db
if [ ! -f .database-initialized ]; then
    # This SQL refuses an existing role/database rather than silently resetting credentials.
    python3 - <<'PY' | docker compose exec -T db psql -U postgres -d postgres -X --quiet
import json
c = json.load(open('bootstrap.json'))
for key in ('migration_password', 'runtime_password'):
    value = c[key].replace("'", "''")
    print("\\set " + key + " '" + value + "'")
print(open('bootstrap_database.sql').read())
PY
    touch .database-initialized
fi
rm -f bootstrap.json
docker compose up -d app
echo 'Database initialized; application startup requested. Public proxy remains separate.'
