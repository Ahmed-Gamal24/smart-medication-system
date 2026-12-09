#!/usr/bin/env python3
"""Private release checks and HTTPS exposure after a successful recovery drill."""
import argparse
from contextlib import contextmanager
import json
import socket
import ssl
import subprocess
import time
import urllib.error
import urllib.request

from common import load, save, PRIVATE
from vm import remote, ssh_options


def request(origin, path, body=None, token=None, headers=None):
    headers = dict(headers or {})
    if token:
        headers['Authorization'] = 'Bearer ' + token
    if body is not None:
        headers['Content-Type'] = 'application/json'
    call = urllib.request.Request(origin + path, headers=headers,
                                  data=json.dumps(body).encode() if body is not None else None)
    with urllib.request.urlopen(call, timeout=20, context=ssl.create_default_context()) as response:
        return response.read()


def wait_ready(origin):
    until = time.monotonic() + 360
    while time.monotonic() < until:
        try:
            if json.loads(request(origin, '/readyz')).get('status') == 'UP':
                return
        except (OSError, ValueError):
            pass
        time.sleep(4)
    raise SystemExit('Readiness did not pass; public release refused. Inspect private app logs.')


def transport_checks(origin):
    with urllib.request.urlopen(origin + '/readyz', timeout=20) as response:
        if 'max-age=31536000' not in response.headers.get('Strict-Transport-Security', ''):
            raise SystemExit('Missing HTTPS HSTS header')
        if response.headers.get('X-Content-Type-Options') != 'nosniff':
            raise SystemExit('Missing content-type protection')

    class NoRedirect(urllib.request.HTTPRedirectHandler):
        def redirect_request(self, req, fp, code, msg, headers, newurl):
            return None

    try:
        urllib.request.build_opener(NoRedirect()).open(origin.replace('https://', 'http://', 1) + '/readyz', timeout=20)
        raise SystemExit('Plain HTTP did not redirect to HTTPS')
    except urllib.error.HTTPError as response:
        if response.code != 308 or response.headers.get('Location') != origin + '/readyz':
            raise SystemExit('Unexpected HTTP redirect target/status')
    return {'httpRedirect': 308, 'hsts': True, 'contentTypeProtection': True}


@contextmanager
def tunnel(port=0):
    values = load('vm-outputs.json')
    try:
        with socket.socket() as available:
            available.bind(('127.0.0.1', port))
            port = available.getsockname()[1]
    except OSError:
        raise SystemExit('Local owner port is unavailable. Close the existing tunnel or choose --port 18081.') from None
    args = ['ssh', *ssh_options(), '-N', '-o', 'ExitOnForwardFailure=yes',
            '-o', 'ServerAliveInterval=15', '-o', 'ServerAliveCountMax=2',
            '-L', f'127.0.0.1:{port}:127.0.0.1:8080', values['adminUsername'] + '@' + values['publicIp']]
    with (PRIVATE / 'ssh-tunnel.log').open('a') as log:
        process = subprocess.Popen(args, stdout=subprocess.DEVNULL, stderr=log)
        try:
            deadline = time.monotonic() + 30
            while time.monotonic() < deadline:
                if process.poll() is not None:
                    raise SystemExit('SSH connection failed. If your network IP changed, run '
                                     'python3 ops/azure/vm_owner.py --refresh-ip. '
                                     'Details: .local-build/azure-staging/ssh-tunnel.log')
                try:
                    with socket.create_connection(('127.0.0.1', port), timeout=0.2):
                        break
                except OSError:
                    time.sleep(0.2)
            else:
                raise SystemExit('SSH connection timed out before the owner port opened. '
                                 'If your network IP changed, use vm_owner.py --refresh-ip.')
            yield 'http://127.0.0.1:' + str(port)
        finally:
            if process.poll() is None:
                process.terminate()
            try:
                process.wait(timeout=15)
            except subprocess.TimeoutExpired:
                process.kill()
                process.wait()


def private_checks():
    credentials, values = load('credentials.json'), load('vm-outputs.json')
    with tunnel() as origin:
        print('Waiting for private application readiness...', flush=True)
        wait_ready(origin)
        assert json.loads(request(origin, '/actuator/health'))['status'] == 'UP', 'Overall health including SMTP failed'
        session = json.loads(request(origin, '/auth/admin-login',
                             {'email': credentials['adminEmail'], 'password': credentials['adminPassword']}))
        token = session['accessToken']
        try:
            request(origin, '/api/admin/platform/overview', token=token)
            request(origin, '/api/reference-data/egypt-care', token=token)
        finally:
            request(origin, '/auth/logout', body={}, token=token)
        remote('''set -e
sudo -n python3 - <<'PY'
from pathlib import Path
p=Path('/opt/dawak/app.env')
lines=[x for x in p.read_text().splitlines() if not x.startswith(('BOOTSTRAP_ADMIN_EMAIL=','BOOTSTRAP_ADMIN_PASSWORD='))]
p.write_text('\\n'.join(lines)+'\\n')
p.chmod(0o600)
PY
cd /opt/dawak
sudo -n docker compose up -d --force-recreate app
''', root=True)
        wait_ready(origin)
        assert json.loads(request(origin, '/actuator/health'))['status'] == 'UP'
    evidence = remote('''sudo -n bash -se <<'ROOT'
cd /opt/dawak
docker compose exec -T --interactive=false db psql -U postgres -d smart_medication_prod -XAtc "SELECT count(*) FROM pg_stat_ssl s JOIN pg_stat_activity a USING (pid) WHERE s.ssl AND a.usename IN ('medication_runtime','medication_migrator');"
python3 - <<'PY'
from pathlib import Path
assert not any(x.startswith('BOOTSTRAP_ADMIN_') for x in Path('app.env').read_text().splitlines())
PY
ROOT
''', capture=True)
    if not evidence.strip().isdigit() or int(evidence.strip()) < 1:
        raise SystemExit('No TLS database application session found; public release refused.')
    save('vm-private-checks.json', {'origin': values['publicOrigin'], 'readiness': 'UP',
                                  'healthIncludingSmtp': 'UP', 'administratorApi': 'passed',
                                  'referenceData': 'passed', 'bootstrapRemoved': True,
                                  'encryptedDatabaseSessions': int(evidence.strip())})
    print('Private checks passed: database TLS, owner sign-in/API, reference data and SMTP connectivity. Bootstrap removed.')


def network_checks():
    evidence = remote('''cd /opt/dawak
python3 - <<'PY'
import subprocess,urllib.request,json
req=urllib.request.Request('http://169.254.169.254/metadata/instance?api-version=2021-02-01',headers={'Metadata':'true'})
with urllib.request.build_opener(urllib.request.ProxyHandler({})).open(req,timeout=10) as response:
    host=response.status
probe=subprocess.run(['docker','compose','exec','-T','app','bash','-c','timeout 3 bash -c "echo > /dev/tcp/169.254.169.254/80"'],capture_output=True)
if host!=200 or probe.returncode==0:
    raise SystemExit('Container identity isolation check failed')
subprocess.run(['iptables','-C','DOCKER-USER','-d','169.254.169.254/32','-j','REJECT'],check=True)
print(json.dumps({'hostMetadataStatus':host,'applicationMetadataBlocked':True}))
PY
''', capture=True, root=True)
    checks = json.loads(evidence)
    checks['origin'] = load('vm-outputs.json')['publicOrigin']
    save('vm-network-checks.json', checks)
    print('Host managed identity works; application container access is blocked.')


def _expose():
    values = load('vm-outputs.json')
    for name in ['vm-private-checks.json', 'vm-recovery-verification.json', 'vm-network-checks.json']:
        if load(name).get('origin') != values['publicOrigin']:
            raise SystemExit('Matching private/recovery evidence is required before public exposure.')
    remote('''set -e
cd /opt/dawak
sudo -n docker compose run -T --interactive=false --rm --no-deps proxy caddy validate --config /etc/caddy/Caddyfile
sudo -n docker compose up -d proxy
''', root=True)
    origin = values['publicOrigin']
    print('Waiting for public HTTPS certificate and readiness...', flush=True)
    wait_ready(origin)
    transport = transport_checks(origin)
    checks = {}
    for path in ['/admin', '/admin/', '/auth/admin-login', '/api/admin/platform/overview',
                 '/actuator/metrics', '/actuator/info', '/v3/api-docs', '/swagger-ui.html',
                 '/%61dmin/', '/auth/admin%2dlogin', '/api/%61dmin/platform/overview']:
        try:
            request(origin, path, headers={'X-Forwarded-For': '127.0.0.1'})
            raise SystemExit('Public operator route was exposed; stop proxy and inspect: ' + path)
        except urllib.error.HTTPError as error:
            if error.code not in (400, 404):
                raise SystemExit('Unexpected operator boundary response: ' + str(error.code) + ' ' + path)
            checks[path] = error.code
    try:
        request(origin, '/api/reference-data/egypt-care')
        raise SystemExit('Anonymous reference endpoint unexpectedly succeeded')
    except urllib.error.HTTPError as error:
        assert error.code == 401
    save('vm-public-checks.json', {'origin': origin, 'tlsHostnameVerified': True,
                                 'readiness': 'UP', 'operatorBoundary': checks, 'anonymousApi': 401,
                                 'transport': transport})
    state = load('manifest.json')
    state.update(status='HTTPS beta live; physical-device QA and store release pending', publicOrigin=origin)
    save('manifest.json', state)
    print('Public HTTPS beta verified: ' + origin)


def expose():
    try:
        _expose()
    except BaseException:
        try:
            remote('cd /opt/dawak\ndocker compose stop proxy\n', root=True)
        except Exception:
            print('Could not stop the proxy through SSH; inspect it through Azure management immediately.')
        raise


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('phase', choices=['private', 'network', 'expose'])
    try:
        {'private': private_checks, 'network': network_checks, 'expose': expose}[parser.parse_args().phase]()
    except urllib.error.HTTPError as error:
        raise SystemExit('HTTP check failed: ' + str(error.code) + '. No credentials or response body printed.')
