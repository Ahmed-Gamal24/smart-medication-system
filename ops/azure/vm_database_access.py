#!/usr/bin/env python3
"""Root-only provisioning of a data-editing login and one private SSH destination.

Input contains a SCRAM verifier, never the owner's plaintext password. No database
container or public listener is restarted/created. Schema changes remain with Flyway.
"""
import ipaddress
import json
import os
from pathlib import Path
import re
import subprocess
import sys


def database_address(value):
    address = ipaddress.IPv4Address(value)
    network = ipaddress.IPv4Network('172.30.80.0/24')
    if address not in network or address in (network.network_address, network.broadcast_address, network.network_address + 1):
        raise ValueError('Expected an actual database container on the private Compose subnet')
    return str(address)


def forwarding_config(text, address):
    address = database_address(address)
    if re.search(r'^\s*Match\b', text, re.I | re.M):
        raise ValueError('Unexpected conditional SSH configuration; inspect manually')
    lines = list(re.finditer(r'^\s*PermitOpen[ \t]+([^\n]+)$', text, re.I | re.M))
    if len(lines) != 1:
        raise ValueError('Expected exactly one reviewed PermitOpen directive')
    destinations = lines[0].group(1).split()
    if '127.0.0.1:8080' not in destinations or len(destinations) > 2:
        raise ValueError('Unexpected existing SSH destinations')
    for destination in destinations:
        if destination == '127.0.0.1:8080':
            continue
        host, port = destination.rsplit(':', 1)
        database_address(host)
        if port != '5432':
            raise ValueError('Unexpected existing SSH destination port')
    return text[:lines[0].start()] + 'PermitOpen 127.0.0.1:8080 ' + address + ':5432' + text[lines[0].end():]


def provision():
    os.umask(0o077)
    if os.geteuid() != 0:
        raise SystemExit('Run only as root on the existing VM')
    payload = json.loads(Path(sys.argv[1]).read_text())
    if payload['username'] != 'medication_owner' or not re.fullmatch(
        r'SCRAM-SHA-256\$4096:[A-Za-z0-9+/=]+\$[A-Za-z0-9+/=]+:[A-Za-z0-9+/=]+', payload['verifier']
    ):
        raise SystemExit('Unexpected role or password verifier format')
    root = Path('/opt/dawak')
    compose = ['docker', 'compose', '--project-directory', str(root)]
    identifier = subprocess.check_output([*compose, 'ps', '-q', 'db'], text=True).strip()
    info = json.loads(subprocess.check_output(['docker', 'inspect', identifier]))[0]
    if info['HostConfig']['PortBindings']:
        raise SystemExit('Database unexpectedly publishes a host port; inspect before granting access')
    address = database_address(info['NetworkSettings']['Networks']['dawak_default']['IPAddress'])
    psql = [*compose, 'exec', '-T', 'db', 'psql', '-X', '-v', 'ON_ERROR_STOP=1',
            '-U', 'postgres', '-d', 'smart_medication_prod']
    exists = subprocess.check_output([*psql, '-Atc', "SELECT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='medication_owner')"], text=True).strip() == 't'
    marker = root / 'database-owner-access.json'
    if exists:
        if not marker.exists() or json.loads(marker.read_text())['verifier'] != payload['verifier']:
            raise SystemExit('An existing owner login was not created by this private state; no password was reset')
        check = "SELECT NOT (rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolbypassrls) AND rolpassword='" + payload['verifier'] + "' FROM pg_authid WHERE rolname='medication_owner'"
        if subprocess.check_output([*psql, '-At'], input=check + ';\n', text=True).strip() != 't':
            raise SystemExit('Existing owner role differs from its reviewed scope')
    create = '' if exists else "CREATE ROLE medication_owner LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS CONNECTION LIMIT 5 PASSWORD '" + payload['verifier'] + "';\n"
    sql = """BEGIN;
""" + create + """
GRANT CONNECT ON DATABASE smart_medication_prod TO medication_owner;
GRANT USAGE ON SCHEMA public TO medication_owner;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO medication_owner;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO medication_owner;
REVOKE ALL ON public.flyway_schema_history, public.audit_events FROM medication_owner;
GRANT SELECT ON public.flyway_schema_history, public.audit_events TO medication_owner;
ALTER DEFAULT PRIVILEGES FOR ROLE medication_migrator IN SCHEMA public GRANT SELECT ON TABLES TO medication_owner;
ALTER ROLE medication_owner SET statement_timeout = '30s';
ALTER ROLE medication_owner SET lock_timeout = '5s';
ALTER ROLE medication_owner SET idle_in_transaction_session_timeout = '5min';
COMMIT;
"""
    subprocess.run(psql, input=sql, text=True, check=True, stdout=subprocess.DEVNULL,
                   stderr=subprocess.PIPE)
    marker.write_text(json.dumps({**payload, 'databaseAddress': address}, indent=2) + '\n')
    marker.chmod(0o600)
    config = Path('/etc/ssh/sshd_config.d/00-dawak-hardening.conf')
    old = config.read_text()
    new = forwarding_config(old, address)
    if new != old:
        backup = root / 'sshd-before-database-access.conf'
        if not backup.exists():
            backup.write_text(old)
            backup.chmod(0o600)
        temporary = config.with_suffix('.conf.updating')
        temporary.write_text(new)
        temporary.chmod(0o600)
        temporary.replace(config)
        try:
            subprocess.run(['sshd', '-t'], check=True, capture_output=True)
            effective = subprocess.check_output(['sshd', '-T'], text=True)
            expected = 'permitopen 127.0.0.1:8080 ' + address + ':5432'
            if expected not in effective.splitlines():
                raise RuntimeError('Effective SSH destinations differ; configuration restored')
            subprocess.run(['systemctl', 'reload', 'ssh'], check=True)
        except BaseException:
            config.write_text(old)
            config.chmod(0o600)
            subprocess.run(['systemctl', 'reload', 'ssh'], check=True)
            raise
    print(json.dumps({'username': 'medication_owner', 'databaseAddress': address,
                      'databasePublished': False, 'sshDestinations': ['127.0.0.1:8080', address + ':5432'],
                      'dataEditing': True, 'schemaEditing': False, 'restartedDatabase': False}))


if __name__ == '__main__':
    try:
        provision()
    except Exception as error:
        # Never print SQL or a password verifier in a traceback.
        raise SystemExit('Database access setup failed (' + type(error).__name__ + '); inspect existing configuration') from None
