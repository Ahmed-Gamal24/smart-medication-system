#!/usr/bin/env python3
"""Root-only catalog operator inside the VM; secrets never leave app.env/memory."""
import hashlib
import ipaddress
import json
import os
from pathlib import Path
import subprocess
import sys
import time


def dotenv_value(text, key):
    values = [line.split('=', 1)[1] for line in text.splitlines() if line.startswith(key + '=')]
    if len(values) != 1:
        raise ValueError('Expected exactly one existing migration credential')
    value = values[0]
    return (json.loads(value) if value.startswith('"') else value).replace('$$', '$')


def main():
    os.umask(0o077)
    if os.geteuid() != 0:
        raise SystemExit('Root-only operator execution required')
    work = Path(sys.argv[1]).resolve()
    if work.parent != Path('/opt/dawak/catalog-imports'):
        raise SystemExit('Unexpected operator workspace')
    sys.path.insert(0, str(work / 'ops/directory'))
    from import_catalog import apply, validate
    import psycopg
    if psycopg.__version__ != '3.3.9':
        raise SystemExit('Use the reviewed psycopg version')
    proposal = json.loads((work / 'proposal.json').read_text())
    snapshot = work / 'snapshot.json'
    if hashlib.sha256(snapshot.read_bytes()).hexdigest() != proposal['snapshotSha256']:
        raise SystemExit('Uploaded reviewed snapshot checksum mismatch')
    data = json.loads(snapshot.read_text())
    records = validate(data)
    address = subprocess.check_output(['docker', 'inspect', '--format',
        '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}', 'dawak-db-1'], text=True).strip()
    if ipaddress.ip_address(address) not in ipaddress.ip_network('172.30.80.0/24'):
        raise SystemExit('Database is outside the reviewed private Compose subnet')
    password = dotenv_value(Path('/opt/dawak/app.env').read_text(), 'MIGRATION_DB_PASSWORD')
    with psycopg.connect(host='db', hostaddr=address, port=5432, dbname='smart_medication_prod',
                         user='medication_migrator', password=password, sslmode='verify-full',
                         sslrootcert='/opt/dawak/ca.crt', connect_timeout=20) as connection:
        with connection.cursor() as cur:
            cur.execute("SELECT max(version::int) FROM flyway_schema_history WHERE success AND version ~ '^[0-9]+$'")
            if cur.fetchone()[0] < 19:
                raise SystemExit('Deploy V19 before importing reference data')
        batch = apply(connection, data, proposal['publishNew'])
    evidence = {**proposal, 'importId': batch, 'completedAt': time.time(),
                'records': len(records), 'databaseTlsVerified': True}
    (work / 'evidence.json').write_text(json.dumps(evidence, indent=2) + '\n')
    print(json.dumps(evidence))


if __name__ == '__main__':
    try:
        main()
    except Exception as error:
        diagnostic = Path('/opt/dawak/last-catalog-error.txt')
        diagnostic.write_text(repr(error) + '\n')
        diagnostic.chmod(0o600)
        raise SystemExit('Catalog operation failed (' + type(error).__name__ + '); inspect root-only diagnostics') from None
