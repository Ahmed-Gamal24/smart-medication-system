#!/usr/bin/env python3
"""Explicit VM deployment phases. No phase reads development owner credentials.

Run `provision` only after approving the region/cost and updating the private manifest.
`access` verifies the SSH host key through authenticated Azure management, not TOFU.
`stage` uploads the verified JAR/configuration and starts only the private app/database.
Public HTTPS and recovery verification are separate operator steps in the runbook.
"""
import argparse
import hashlib
import json
import re
import shutil
import subprocess

from common import az, load, PRIVATE, ROOT, save


def deployment_outputs():
    state = load('manifest.json')
    result = az('deployment', 'group', 'show', '-g', state['resourceGroup'], '-n', 'dawak-staging-vm')
    if result['properties']['provisioningState'] != 'Succeeded':
        raise SystemExit('Wait for successful VM provisioning before proceeding.')
    values = {k: v['value'] for k, v in result['properties']['outputs'].items()}
    save('vm-outputs.json', values)
    return values


def ssh_options():
    return ['-i', str(PRIVATE / 'vm-ssh-key'), '-o', 'BatchMode=yes',
            '-o', 'ConnectTimeout=20', '-o', 'StrictHostKeyChecking=yes',
            '-o', 'UserKnownHostsFile=' + str(PRIVATE / 'vm-known-hosts')]


def remote(script, capture=False, root=False):
    values = load('vm-outputs.json')
    host = values['adminUsername'] + '@' + values['publicIp']
    shell = ['sudo', '-n', 'bash', '-se'] if root else ['bash', '-s']
    result = subprocess.run(['ssh', *ssh_options(), host, *shell],
                            input=script, text=True, capture_output=capture, check=True)
    return result.stdout if capture else None


def env_file(path, values):
    # JSON quoting is accepted by Compose dotenv; $$ preserves literal dollars.
    lines = []
    for key, value in values.items():
        value = str(value)
        if not re.fullmatch(r'[A-Z][A-Z0-9_]*', key) or any(c in value for c in '\r\n\0'):
            raise ValueError('Invalid environment entry')
        lines.append(key + '=' + json.dumps(value, ensure_ascii=False).replace('$', '$$'))
    path.write_text('\n'.join(lines) + '\n')
    path.chmod(0o600)


def provision():
    state = load('manifest.json')
    if state.get('deploymentStrategy') != 'vm-containers':
        raise SystemExit('Review and select the VM strategy in private deployment state first.')
    parameters = load('vm-parameters.json')['parameters']
    if parameters['location']['value'] != state['location']:
        raise SystemExit('Manifest and template parameters target different regions.')
    template = PRIVATE / 'vm.json'
    az('bicep', 'build', '--file', str(ROOT / 'ops/azure/vm.bicep'), '--outfile', str(template))
    az('group', 'create', '--name', state['resourceGroup'], '--location', state['location'],
       '--tags', 'application=dawak', 'environment=staging', 'purpose=graduation-project')
    existing = az('vm', 'list', '-g', state['resourceGroup'])
    if any(vm['name'] != state['vmName'] for vm in existing):
        raise SystemExit('This group already hosts a different VM. Refusing to create another billed host; recover its private state first.')
    args = ['-g', state['resourceGroup'], '-n', 'dawak-staging-vm', '--template-file', str(template),
            '--parameters', '@' + str(PRIVATE / 'vm-parameters.json')]
    az('deployment', 'group', 'validate', *args)
    print('VM validation passed; submitting the reviewed infrastructure.', flush=True)
    az('deployment', 'group', 'create', *args, '--no-wait')


def access():
    state, values = load('manifest.json'), deployment_outputs()
    result = az('vm', 'run-command', 'invoke', '-g', state['resourceGroup'], '-n', values['vmName'],
                '--command-id', 'RunShellScript', '--scripts', 'cat /etc/ssh/ssh_host_ed25519_key.pub')
    keys = re.findall(r'^ssh-ed25519 ([A-Za-z0-9+/=]+)(?: .*)?$',
                      '\n'.join(x['message'] for x in result['value']), flags=re.MULTILINE)
    if len(keys) != 1:
        raise SystemExit('Azure did not return exactly one Ed25519 host key; SSH access refused.')
    known = PRIVATE / 'vm-known-hosts'
    expected = values['publicIp'] + ' ssh-ed25519 ' + keys[0] + '\n'
    if known.exists() and known.read_text() != expected:
        raise SystemExit('SSH host identity changed. Investigate; do not overwrite the pinned key.')
    known.write_text(expected)
    known.chmod(0o600)
    remote('set -e\nsudo -n cloud-init status --wait\nsudo -n docker compose version\n')


def stage():
    credentials, values = load('credentials.json'), load('vm-outputs.json')
    jar = ROOT / 'target/smart-medication-app-0.0.1-SNAPSHOT.jar'
    if not jar.is_file():
        raise SystemExit('Build and verify the Java 21 backend first.')
    release = PRIVATE / 'vm-release'
    release.mkdir(mode=0o700, exist_ok=True)
    release.chmod(0o700)
    files = {
        'vm-compose.yaml': 'compose.yaml', 'runtime.Dockerfile': 'Dockerfile',
        'vm-install.sh': 'vm-install.sh', 'backup_blob.py': 'backup_blob.py',
        'vm-backup.sh': 'vm-backup.sh', 'dawak-backup.service': 'dawak-backup.service',
        'dawak-backup.timer': 'dawak-backup.timer',
        'vm-network-guard.service': 'vm-network-guard.service',
        'vm-network-guard.sh': 'vm-network-guard.sh',
        'docker-network-guard.conf': 'docker-network-guard.conf',
    }
    for source, name in files.items():
        shutil.copyfile(ROOT / 'ops/azure' / source, release / name)
    shutil.copyfile(ROOT / 'ops/Caddyfile', release / 'Caddyfile')
    shutil.copyfile(ROOT / 'ops/bootstrap_database.sql', release / 'bootstrap_database.sql')
    shutil.copyfile(jar, release / 'app.jar')
    runtime = {
        'DATABASE_URL': 'jdbc:postgresql://db:5432/smart_medication_prod?sslmode=verify-full&sslrootcert=/run/db-ca/ca.crt',
        'DB_USERNAME': 'medication_runtime', 'DB_PASSWORD': credentials['runtimePassword'],
        'MIGRATION_DB_USERNAME': 'medication_migrator', 'MIGRATION_DB_PASSWORD': credentials['migrationPassword'],
        'JWT_SECRET': credentials['jwtSecret'], 'DATA_ENCRYPTION_KEY': credentials['dataEncryptionKey'],
        'PUBLIC_APP_URL': values['publicOrigin'], 'PUSH_ENABLED': 'false', 'JOBS_ENABLED': 'true',
        'BOOTSTRAP_ADMIN_EMAIL': credentials['adminEmail'], 'BOOTSTRAP_ADMIN_PASSWORD': credentials['adminPassword'],
    }
    runtime.update({k: credentials['mail'][k] for k in
                    ('MAIL_HOST', 'MAIL_PORT', 'MAIL_USERNAME', 'MAIL_PASSWORD', 'MAIL_FROM')})
    env_file(release / 'app.env', runtime)
    env_file(release / 'db.env', {'POSTGRES_PASSWORD': credentials['postgresAdminPassword']})
    bootstrap = {'migration_password': credentials['migrationPassword'], 'runtime_password': credentials['runtimePassword']}
    (release / 'bootstrap.json').write_text(json.dumps(bootstrap))
    (release / 'bootstrap.json').chmod(0o600)
    revision = subprocess.check_output(['git', 'rev-parse', 'HEAD'], cwd=ROOT, text=True).strip()
    metadata = {'revision': revision, 'operationsRevision': revision,
                'jarSha256': hashlib.sha256(jar.read_bytes()).hexdigest(),
                'publicOrigin': values['publicOrigin'], 'storageAccount': values['storageAccount']}
    (release / 'release.json').write_text(json.dumps(metadata, indent=2) + '\n')
    recipient = PRIVATE / 'backup-recipient.txt'
    if not recipient.is_file():
        raise SystemExit('Generate the backup key pair locally first; upload only its public recipient.')
    shutil.copyfile(recipient, release / 'backup-recipient.txt')
    for file in release.iterdir():
        file.chmod(0o600)
    remote('set -e\ninstall -d -m 0700 "$HOME/dawak-upload"\n')
    destination = values['adminUsername'] + '@' + values['publicIp'] + ':dawak-upload/'
    subprocess.run(['scp', *ssh_options(), *[str(p) for p in sorted(release.iterdir())], destination], check=True)
    # No environment values appear in the SSH command, process list or Docker build context.
    script = '''set -euo pipefail
sudo -n install -d -m 0700 /opt/dawak
for file in "$HOME"/dawak-upload/*; do
    sudo -n install -o root -g root -m 0600 "$file" /opt/dawak/
done
rm -rf "$HOME/dawak-upload"
sudo -n install -m 0644 /opt/dawak/vm-network-guard.service /etc/systemd/system/
sudo -n install -d /etc/systemd/system/docker.service.d
sudo -n install -m 0644 /opt/dawak/docker-network-guard.conf /etc/systemd/system/docker.service.d/dawak.conf
sudo -n systemctl daemon-reload
sudo -n systemctl enable --now vm-network-guard.service
sudo -n python3 - <<'REMOTE'
import json, subprocess
from pathlib import Path
p=Path('/opt/dawak')
release=json.loads((p/'release.json').read_text())
pins={}
for key, image in [('javaImage','eclipse-temurin:21-jre'),('postgresImage','postgres:18.6'),('caddyImage','caddy:2')]:
    subprocess.run(['docker','pull',image],check=True,stdout=subprocess.DEVNULL)
    info=json.loads(subprocess.check_output(['docker','image','inspect',image]))[0]
    pins[key]=info['RepoDigests'][0]
release.update(pins)
release['appImage']='dawak-backend:'+release['revision'][:12]+'-'+release['jarSha256'][:12]
(p/'release.json').write_text(json.dumps(release,indent=2)+'\\n')
(p/'.env').write_text('POSTGRES_IMAGE='+pins['postgresImage']+'\\nCADDY_IMAGE='+pins['caddyImage']+'\\nAPP_IMAGE='+release['appImage']+'\\nPUBLIC_HOST='+release['publicOrigin'].removeprefix('https://')+'\\n')
context=p/'runtime-image'
context.mkdir(mode=0o700,exist_ok=True)
import shutil
for name in ('Dockerfile','app.jar'): shutil.copyfile(p/name,context/name)
subprocess.run(['docker','build','--build-arg','JAVA_IMAGE='+pins['javaImage'],'-t',release['appImage'],str(context)],check=True)
shutil.rmtree(context)
REMOTE
sudo -n bash /opt/dawak/vm-install.sh
'''
    remote(script)
    print('Private services staged. Verify readiness, remove admin bootstrap and test encrypted recovery before public release.')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('phase', choices=['provision', 'access', 'stage'])
    actions = {'provision': provision, 'access': access, 'stage': stage}
    actions[parser.parse_args().phase]()
