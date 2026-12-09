"""Private local state and quiet Azure CLI execution for the staging runbook."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import time

ROOT = Path(__file__).resolve().parents[2]
PRIVATE = ROOT / '.local-build' / 'azure-staging'


def load(name):
    return json.loads((PRIVATE / name).read_text())


def save(name, data):
    path = PRIVATE / name
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, 'w') as output:
        json.dump(data, output, indent=2)
        output.write('\n')
    os.chmod(path, 0o600)


def az(*arguments):
    executable = os.environ.get('AZURE_CLI') or shutil.which('az')
    if not executable:
        executable = str(ROOT / '.local-tools' / 'azure-cli' / 'bin' / 'az')
    env = dict(os.environ, AZURE_CORE_COLLECT_TELEMETRY='false')
    auth = ROOT / '.local-build' / 'azure-auth'
    if auth.exists():
        env.setdefault('AZURE_CONFIG_DIR', str(auth))
    result = subprocess.run([executable, *arguments, '--output', 'json'],
                            cwd=ROOT, env=env, capture_output=True, text=True)
    if result.returncode:
        name = 'azure-error-' + str(time.time_ns()) + '.json'
        save(name, {'stdout': result.stdout, 'stderr': result.stderr})
        raise SystemExit('Azure operation failed; private diagnostic saved: ' + str(PRIVATE / name))
    return json.loads(result.stdout) if result.stdout.strip() else None


def outputs():
    state = load('manifest.json')
    result = az('deployment', 'group', 'show', '-g', state['resourceGroup'], '-n', 'dawak-staging')
    if result['properties']['provisioningState'] != 'Succeeded':
        raise SystemExit('Infrastructure deployment has not succeeded yet.')
    return {key: value['value'] for key, value in result['properties']['outputs'].items()}
