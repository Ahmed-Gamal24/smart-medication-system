#!/usr/bin/env python3
"""Exercise the bootstrap with a non-superuser operator in disposable PostgreSQL 18."""
import json
import os
from pathlib import Path
import secrets
import subprocess
import time

from common import PRIVATE


def run(*args, **kwargs):
    return subprocess.run(args, check=True, capture_output=True, text=True, **kwargs)


def main():
    name = 'dawak-bootstrap-test-' + secrets.token_hex(4)
    admin_password = secrets.token_urlsafe(36)
    fixture = dict(os.environ, POSTGRES_PASSWORD=secrets.token_urlsafe(36))
    try:
        run('docker', 'run', '--rm', '-d', '--name', name,
            '-p', '127.0.0.1::5432', '--tmpfs', '/var/lib/postgresql',
            '-e', 'PGDATA=/var/lib/postgresql/testdata', '-e', 'POSTGRES_PASSWORD', 'postgres:18.6', env=fixture)
        for attempt in range(40):
            check = subprocess.run(['docker', 'exec', name, 'pg_isready', '-U', 'postgres'], capture_output=True)
            if check.returncode == 0:
                break
            time.sleep(1)
        else:
            raise SystemExit('Disposable PostgreSQL did not become ready.')
        port = json.loads(run('docker', 'inspect', name).stdout)[0]['NetworkSettings']['Ports']['5432/tcp'][0]['HostPort']
        run('docker', 'exec', '-i', name, 'psql', '-U', 'postgres', '-v', 'ON_ERROR_STOP=1',
            input="create role dawakoperator login nosuperuser createdb createrole password '" + admin_password + "';")
        env = dict(os.environ, BOOTSTRAP_DB_HOST='127.0.0.1', BOOTSTRAP_DB_TEST_PORT=port,
                   BOOTSTRAP_DB_OPERATOR='dawakoperator', BOOTSTRAP_DB_OPERATOR_PASSWORD=admin_password,
                   BOOTSTRAP_MIGRATION_PASSWORD=secrets.token_urlsafe(36), BOOTSTRAP_RUNTIME_PASSWORD=secrets.token_urlsafe(36))
        command = [str(Path(os.environ['JAVA_HOME']) / 'bin/java'), '-jar', str(PRIVATE / 'database-bootstrap.jar'), '--test-localhost']
        for _ in range(2):
            run(*command, env=env)
        run('docker', 'exec', '-i', name, 'psql', '-U', 'postgres', '-d', 'smart_medication_prod', '-v', 'ON_ERROR_STOP=1',
            input='set role medication_migrator; create table bootstrap_refusal_check(id integer);')
        refusal = subprocess.run(command, env=env, capture_output=True, text=True)
        if refusal.returncode == 0:
            raise SystemExit('Bootstrap did not refuse a nonempty database.')
        print('Bootstrap checks passed: restricted operator, role separation, restart verification, nonempty DB refusal.')
    except subprocess.CalledProcessError as error:
        # Capture only sanitized Java diagnostic; SQL and Docker stderr can contain credentials.
        if 'Database bootstrap failed:' in (error.stderr or ''):
            print(error.stderr.strip())
        raise SystemExit('Disposable bootstrap verification failed; no live database was used.')
    finally:
        subprocess.run(['docker', 'rm', '-f', name], capture_output=True)


if __name__ == '__main__':
    main()
