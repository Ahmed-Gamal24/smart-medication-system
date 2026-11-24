#!/usr/bin/env python3
"""Import a pinned, reviewed catalog through SSH and verified PostgreSQL TLS.

The database port remains private. The migration login stays in operator memory,
never command-line arguments. Dry run is the default; no clinical data is imported.
"""
import argparse
from contextlib import contextmanager
import hashlib
import ipaddress
import json
from pathlib import Path
import re
import socket
import subprocess
import sys
import tempfile
import time

from common import PRIVATE, ROOT, load, save
from vm import remote, ssh_options

sys.path.insert(0, str(ROOT / 'ops/directory'))
from import_catalog import apply, validate


@contextmanager
def database():
    """Forward only loopback; PostgreSQL TLS still verifies the db certificate name."""
    import psycopg
    address = remote("""cd /opt/dawak
sudo -n docker inspect --format '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' dawak-db-1
""", capture=True).strip()
    if ipaddress.ip_address(address) not in ipaddress.ip_network('172.30.80.0/24'):
        raise SystemExit('Database is not on the reviewed private Compose subnet')
    certificate = remote('sudo -n cat /opt/dawak/ca.crt\n', capture=True)
    with tempfile.TemporaryDirectory(prefix='directory-db-', dir=PRIVATE) as folder:
        ca = Path(folder) / 'ca.crt'
        ca.write_text(certificate)
        with socket.socket() as available:
            available.bind(('127.0.0.1', 0))
            port = available.getsockname()[1]
        values = load('vm-outputs.json')
        args = ['ssh', *ssh_options(), '-N', '-o', 'ExitOnForwardFailure=yes',
                '-o', 'ServerAliveInterval=15', '-o', 'ServerAliveCountMax=2', '-L',
                f'127.0.0.1:{port}:{address}:5432', values['adminUsername'] + '@' + values['publicIp']]
        with (PRIVATE / 'directory-ssh.log').open('a') as log:
            process = subprocess.Popen(args, stdout=subprocess.DEVNULL, stderr=log)
            try:
                until = time.monotonic() + 30
                while True:
                    if process.poll() is not None or time.monotonic() >= until:
                        raise SystemExit('Private database tunnel failed; no catalog changes applied')
                    try:
                        with socket.create_connection(('127.0.0.1', port), timeout=.2):
                            break
                    except OSError:
                        time.sleep(.2)
                credentials = load('credentials.json')
                with psycopg.connect(host='db', hostaddr='127.0.0.1', port=port,
                                      dbname='smart_medication_prod', user='medication_migrator',
                                      password=credentials['migrationPassword'], sslmode='verify-full',
                                      sslrootcert=str(ca), connect_timeout=20) as connection:
                    yield connection
            finally:
                process.terminate()
                try:
                    process.wait(timeout=10)
                except subprocess.TimeoutExpired:
                    process.kill()
                    process.wait()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('snapshot', type=Path)
    parser.add_argument('--sha256', required=True, help='Checksum of the reviewed publication subset')
    parser.add_argument('--apply', action='store_true')
    parser.add_argument('--publish-new', action='store_true')
    args = parser.parse_args()
    digest = hashlib.sha256(args.snapshot.read_bytes()).hexdigest()
    if not re.fullmatch('[a-f0-9]{64}', args.sha256) or digest != args.sha256:
        raise SystemExit('Reviewed snapshot checksum mismatch; no changes applied')
    data = json.loads(args.snapshot.read_text())
    records = validate(data)
    evidence = {'origin': load('vm-outputs.json')['publicOrigin'], 'snapshotSha256': digest,
                'records': len(records), 'mode': 'apply' if args.apply else 'dry-run',
                'publishNew': args.publish_new}
    print(json.dumps(evidence), flush=True)
    if args.apply:
        with database() as connection:
            with connection.cursor() as cur:
                cur.execute("SELECT max(version::int) FROM flyway_schema_history WHERE success AND version ~ '^[0-9]+$'")
                if cur.fetchone()[0] < 19:
                    raise SystemExit('Deploy V19 before importing public reference data')
            evidence['importId'] = apply(connection, data, args.publish_new)
        evidence['completedAt'] = time.time()
        save('directory-import-' + digest[:16] + '.json', evidence)
        print('Reviewed reference catalog imported. Account and clinical tables were not written.')


if __name__ == '__main__':
    main()
