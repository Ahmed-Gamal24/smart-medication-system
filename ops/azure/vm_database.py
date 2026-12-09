#!/usr/bin/env python3
"""Private desktop SQL access: prepare once, then open a pinned SSH tunnel or DBeaver.

Passwords remain in ignored mode-0600 local files and a DBeaver variable file. Neither
plaintext credentials nor database data are printed, sent as CLI arguments or uploaded.
"""
import argparse
import base64
from contextlib import contextmanager
import hashlib
import hmac
import json
import os
from pathlib import Path
import secrets
import socket
import subprocess
import time

from common import PRIVATE, ROOT, load, save
from vm import remote, ssh_options
from vm_owner import refresh_operator_ip
from vm_database_access import database_address

LOCAL_PORT = 15432


def scram_verifier(password, salt=None):
    salt = salt if salt is not None else secrets.token_bytes(16)
    salted = hashlib.pbkdf2_hmac('sha256', password.encode(), salt, 4096)
    stored = hashlib.sha256(hmac.digest(salted, b'Client Key', 'sha256')).digest()
    server = hmac.digest(salted, b'Server Key', 'sha256')
    encode = lambda value: base64.b64encode(value).decode()
    return 'SCRAM-SHA-256$4096:' + encode(salt) + '$' + encode(stored) + ':' + encode(server)


def prepare():
    state_file = PRIVATE / 'database-owner.json'
    if not state_file.exists():
        password = secrets.token_urlsafe(36)
        save(state_file.name, {'username': 'medication_owner', 'password': password,
                               'verifier': scram_verifier(password)})
    state = load(state_file.name)
    values = load('vm-outputs.json')
    proposal = PRIVATE / 'database-access-proposal.json'
    proposal.write_text(json.dumps({k: state[k] for k in ['username', 'verifier']}) + '\n')
    proposal.chmod(0o600)
    remote('install -d -m 0700 "$HOME/dawak-database-access"\n')
    subprocess.run(['scp', *ssh_options(), str(proposal), str(ROOT / 'ops/azure/vm_database_access.py'),
                    values['adminUsername'] + '@' + values['publicIp'] + ':dawak-database-access/'], check=True)
    result = remote('''set -euo pipefail
sudo -n install -m 0600 "$HOME/dawak-database-access/database-access-proposal.json" /opt/dawak/database-access-proposal.json
sudo -n install -m 0600 "$HOME/dawak-database-access/vm_database_access.py" /opt/dawak/vm_database_access.py
sudo -n python3 /opt/dawak/vm_database_access.py /opt/dawak/database-access-proposal.json
rm -rf "$HOME/dawak-database-access"
''', capture=True)
    settings = json.loads(result)
    save('database-access-settings.json', settings)
    certificate = remote('sudo -n cat /opt/dawak/ca.crt\n', capture=True)
    ca = PRIVATE / 'database-ca.crt'
    ca.write_text(certificate)
    ca.chmod(0o600)
    properties = PRIVATE / 'dbeaver.properties'
    properties.write_text('dawak.database.password=' + state['password'] + '\n')
    properties.chmod(0o600)
    print('Private database account and SSH destination prepared. Secrets remain under .local-build/azure-staging/.')


@contextmanager
def tunnel(port=LOCAL_PORT):
    values = load('vm-outputs.json')
    target = database_address(load('database-access-settings.json')['databaseAddress'])
    try:
        with socket.socket() as available:
            available.bind(('127.0.0.1', port))
    except OSError:
        raise SystemExit('Local database port is in use. Use the existing DBeaver window or choose --port 15433') from None
    args = ['ssh', *ssh_options(), '-N', '-o', 'ExitOnForwardFailure=yes',
            '-o', 'ServerAliveInterval=15', '-o', 'ServerAliveCountMax=2', '-L',
            f'127.0.0.1:{port}:{target}:5432', values['adminUsername'] + '@' + values['publicIp']]
    with (PRIVATE / 'database-tunnel.log').open('a') as log:
        process = subprocess.Popen(args, stdout=subprocess.DEVNULL, stderr=log)
        try:
            deadline = time.monotonic() + 30
            while True:
                if process.poll() is not None or time.monotonic() >= deadline:
                    raise SystemExit('SSH database tunnel failed; inspect database-tunnel.log or use --refresh-ip')
                try:
                    with socket.create_connection(('127.0.0.1', port), timeout=.2):
                        break
                except OSError:
                    time.sleep(.2)
            yield process
        finally:
            if process.poll() is None:
                process.terminate()
            try:
                process.wait(timeout=10)
            except subprocess.TimeoutExpired:
                process.kill()
                process.wait()


def launch(port):
    executable = ROOT / '.local-tools/dbeaver/dbeaver/dbeaver'
    if not executable.is_file():
        raise SystemExit('Install DBeaver Community or run without --launch to use your installed SQL client')
    workspace = PRIVATE / 'dbeaver-workspace'
    workspace.mkdir(mode=0o700, exist_ok=True)
    sources = workspace / 'General/.dbeaver/data-sources.json'
    existing = sources.exists() and any(
        value.get('name') == 'Dawak LIVE' for value in json.loads(sources.read_text()).get('connections', {}).values())
    configuration = '|'.join([
        'driver=postgres-jdbc', 'name=Dawak LIVE', 'host=127.0.0.1', 'port=' + str(port),
        'database=smart_medication_prod', 'user=medication_owner',
        'password=${dawak.database.password}', 'savePassword=true', 'autoCommit=false',
        'save=true', 'create=' + ('false' if existing else 'true'), 'openConsole=true',
        'prop.sslmode=verify-ca', 'prop.sslrootcert=' + str(PRIVATE / 'database-ca.crt'),
        'prop.ApplicationName=Dawak owner DBeaver',
    ])
    with (PRIVATE / 'dbeaver.log').open('a') as log:
        child = subprocess.Popen([str(executable), '-vm', '/usr/bin/java', '-data', str(workspace),
                                  '-vars', str(PRIVATE / 'dbeaver.properties'), '-con', configuration,
                                  '-vmargs', '-Xms128m', '-Xmx768m'], cwd=ROOT, stdout=log, stderr=log)
    return child


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('phase', nargs='?', choices=['prepare', 'open'], default='open')
    parser.add_argument('--refresh-ip', action='store_true')
    parser.add_argument('--launch', action='store_true')
    parser.add_argument('--port', type=int, default=LOCAL_PORT)
    args = parser.parse_args()
    if not 1024 < args.port < 65536:
        parser.error('Choose a port from 1025 to 65535')
    os.umask(0o077)
    if args.refresh_ip:
        refresh_operator_ip()
    if args.phase == 'prepare':
        prepare()
        return
    if not (PRIVATE / 'database-access-settings.json').exists():
        raise SystemExit('Run vm_database.py prepare once before opening a connection')
    try:
        with tunnel(args.port) as connection:
            print(f'Private database tunnel ready: 127.0.0.1:{args.port}. Keep this process open.', flush=True)
            child = launch(args.port) if args.launch else None
            while connection.poll() is None and (child is None or child.poll() is None):
                time.sleep(1)
            if connection.poll() is not None:
                raise SystemExit('SSH connection ended; reconnect before executing further queries')
    except KeyboardInterrupt:
        print('\nDatabase tunnel closed. Azure services remain running.')


if __name__ == '__main__':
    main()
