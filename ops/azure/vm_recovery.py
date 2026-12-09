#!/usr/bin/env python3
"""Prove an encrypted off-host backup restores into a disposable local database.

Never writes to the live database. The age identity remains on this workstation.
"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import secrets
import shutil
import subprocess
import tarfile
import tempfile
import time
import uuid

from common import load, save, PRIVATE, ROOT
from vm import remote, ssh_options


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--expected-migration', type=int, default=18,
                        help='Reviewed schema version expected in this recovery drill')
    args = parser.parse_args()
    values = load('vm-outputs.json')
    remote('''set -e
sudo -n install -m 0644 /opt/dawak/dawak-backup.service /etc/systemd/system/
sudo -n install -m 0644 /opt/dawak/dawak-backup.timer /etc/systemd/system/
sudo -n systemctl daemon-reload
sudo -n systemctl start dawak-backup.service
''')
    metadata = json.loads(remote('''sudo -n python3 - <<'PY'
import sys,json,hashlib
from pathlib import Path
sys.path.insert(0,'/opt/dawak')
from backup_blob import transfer
p=Path('/opt/dawak')
name=(p/'last-backup-name.txt').read_text().strip()
target=p/'backup-readback.tar.age'
if target.exists(): target.unlink()
transfer('download',json.loads((p/'release.json').read_text())['storageAccount'],name,target)
digest=hashlib.sha256(target.read_bytes()).hexdigest()
assert digest==hashlib.sha256((p/'last-backup.tar.age').read_bytes()).hexdigest()
print(json.dumps({'name':name,'sha256':digest}))
PY
''', capture=True))
    encrypted = PRIVATE / 'last-verified-backup.tar.age'
    fd = os.open(encrypted, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, 'wb') as output:
        subprocess.run(['ssh', *ssh_options(), values['adminUsername'] + '@' + values['publicIp'],
                        'sudo -n cat /opt/dawak/backup-readback.tar.age'], stdout=output, check=True)
    if hashlib.sha256(encrypted.read_bytes()).hexdigest() != metadata['sha256']:
        raise SystemExit('Downloaded encrypted backup checksum mismatch')
    remote('sudo -n rm -f /opt/dawak/backup-readback.tar.age\n')
    container = 'dawak-restore-drill-' + uuid.uuid4().hex[:12]
    with tempfile.TemporaryDirectory(prefix='restore-drill-', dir=PRIVATE) as directory:
        work = Path(directory)
        archive = work / 'recovery.tar'
        age = shutil.which('age') or str(ROOT / '.local-tools/age/age')
        subprocess.run([age, '--decrypt', '-i',
                        str(PRIVATE / 'backup-identity.txt'), '-o', str(archive), str(encrypted)], check=True)
        with tarfile.open(archive) as backup:
            with (work / 'database.dump').open('wb') as output:
                shutil.copyfileobj(backup.extractfile('database.dump'), output)
            app = backup.extractfile('app.env').read().decode()
            recorded = dict(line.split('=', 1) for line in app.splitlines() if '=' in line)
            data_key = json.loads(recorded['DATA_ENCRYPTION_KEY']).replace('$$', '$')
            if data_key != load('credentials.json')['dataEncryptionKey']:
                raise SystemExit('Recovery archive did not retain the expected encryption key')
        env_file = work / 'postgres.env'
        env_file.write_text('POSTGRES_PASSWORD=' + secrets.token_urlsafe(36) + '\n')
        env_file.chmod(0o600)
        try:
            subprocess.run(['docker', 'run', '--detach', '--name', container, '--network', 'none',
                            '--env-file', str(env_file), '--tmpfs', '/var/lib/postgresql:rw,size=512m',
                            'postgres:18.6'], check=True, stdout=subprocess.DEVNULL)
            for _ in range(60):
                ready = subprocess.run(['docker', 'exec', container, 'pg_isready', '-U', 'postgres'],
                                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
                if ready.returncode == 0:
                    break
                time.sleep(1)
            else:
                raise SystemExit('Disposable restore database did not start')
            psql = ['docker', 'exec', '-i', container, 'psql', '-X', '-v', 'ON_ERROR_STOP=1', '-U', 'postgres']
            sql = "\\set migration_password '" + secrets.token_urlsafe(36) + "'\n"
            sql += "\\set runtime_password '" + secrets.token_urlsafe(36) + "'\n"
            sql += (ROOT / 'ops/bootstrap_database.sql').read_text()
            subprocess.run(psql + ['-d', 'postgres', '--quiet'], input=sql.encode(), check=True,
                           stdout=subprocess.DEVNULL)
            with (work / 'database.dump').open('rb') as dump:
                subprocess.run(['docker', 'exec', '-i', container, 'pg_restore', '--exit-on-error',
                                '--no-owner', '--no-acl', '--role=medication_migrator', '-U', 'postgres',
                                '-d', 'smart_medication_prod'], stdin=dump, check=True)
            # Apply the reviewed runtime grants for the recovered schema. A pre-V19 backup
            # has no directory tables, so exclude only that new table-specific restriction.
            grants = (ROOT / 'src/main/resources/db/migration/afterMigrate__runtime_privileges.sql').read_bytes()
            if args.expected_migration < 19:
                grants = b'\n'.join(line for line in grants.split(b'\n') if b'public.directory_imports' not in line)
            subprocess.run(['docker', 'exec', '-i', container, 'psql', '-X', '-v', 'ON_ERROR_STOP=1',
                            '-U', 'medication_migrator', '-d', 'smart_medication_prod', '--quiet'],
                           input=grants, check=True, stdout=subprocess.DEVNULL)
            sql = """SELECT json_build_object(
                'latestMigration',(SELECT max(version::int) FROM flyway_schema_history WHERE success AND version ~ '^[0-9]+$'),
                'failedMigrations',(SELECT count(*) FROM flyway_schema_history WHERE NOT success),
                'administrators',(SELECT count(*) FROM users WHERE role='admin' AND is_active),
                'runtimeCanRead',has_table_privilege('medication_runtime','public.users','SELECT'),
                'runtimeCanRewriteHistory',has_table_privilege('medication_runtime','public.flyway_schema_history','INSERT,UPDATE,DELETE,TRUNCATE'),
                'runtimeCanRewriteAudit',has_table_privilege('medication_runtime','public.audit_events','UPDATE,DELETE,TRUNCATE'),
                'runtimeCanCreate',has_schema_privilege('medication_runtime','public','CREATE'))::text;"""
            result = subprocess.check_output(psql + ['-d', 'smart_medication_prod', '-Atc', sql], text=True)
            checks = json.loads(result)
            assert checks['latestMigration'] == args.expected_migration and checks['failedMigrations'] == 0
            assert checks['administrators'] >= 1 and checks['runtimeCanRead']
            assert not any(checks[k] for k in ['runtimeCanRewriteHistory', 'runtimeCanRewriteAudit', 'runtimeCanCreate'])
        finally:
            subprocess.run(['docker', 'rm', '-f', '-v', container], check=True, stdout=subprocess.DEVNULL)
    remote('sudo -n systemctl enable --now dawak-backup.timer\n')
    save('vm-recovery-verification.json', {'origin': values['publicOrigin'], 'backup': metadata,
                                         'encryptionKeyRetained': True, 'restoreChecks': checks,
                                         'dailyBackupEnabled': True, 'verifiedAt': time.time(),
                                         'target': 'disposable local PostgreSQL 18.6'})
    print('Encrypted Blob backup downloaded, decrypted locally and restored successfully. Daily backup enabled.')


if __name__ == '__main__':
    main()
