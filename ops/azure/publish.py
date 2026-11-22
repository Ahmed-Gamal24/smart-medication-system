#!/usr/bin/env python3
"""Publish bootstrap or application to the already-provisioned private-DB staging site."""
import argparse
import ipaddress
import json
import re
import ssl
import time
import urllib.error
import urllib.request

from common import az, load, outputs, PRIVATE, ROOT, save


def replace_settings(state, settings):
    # ARM PUT replaces the collection, removing all temporary operator DB credentials.
    save('settings-request.json', {'properties': settings})
    site = az('webapp', 'show', '-g', state['resourceGroup'], '-n', state['appName'])
    url = 'https://management.azure.com' + site['id'] + '/config/appsettings?api-version=2024-11-01'
    az('rest', '--method', 'put', '--url', url, '--body', '@' + str(PRIVATE / 'settings-request.json'))


def request(origin, path, data=None, token=None, extra_headers=None):
    headers = {'Content-Type': 'application/json'}
    if token:
        headers['Authorization'] = 'Bearer ' + token
    if extra_headers:
        headers.update(extra_headers)
    body = json.dumps(data).encode() if data is not None else None
    call = urllib.request.Request(origin + path, data=body, headers=headers)
    with urllib.request.urlopen(call, timeout=25, context=ssl.create_default_context()) as response:
        return response.read()


def wait_ready(origin, bootstrap=False):
    for attempt in range(60):
        try:
            body = request(origin, '/readyz')
            if (bootstrap and body.strip() == b'bootstrap-complete') or (not bootstrap and json.loads(body).get('status') == 'UP'):
                print('Bootstrap ready.' if bootstrap else 'Application readiness passed.', flush=True)
                return
        except (OSError, ValueError):
            pass
        if attempt % 6 == 0:
            print('Waiting for the managed Java process to become ready...', flush=True)
        time.sleep(5)
    raise SystemExit('Readiness timeout; site remains restricted. Inspect private Azure logs before retrying.')


def runtime_settings(state, deployment, credentials):
    settings = {
        'SPRING_PROFILES_ACTIVE': 'prod,azure',
        'DATABASE_URL': 'jdbc:postgresql://' + deployment['postgresHost']
            + ':5432/smart_medication_prod?sslmode=verify-full&sslfactory=org.postgresql.ssl.DefaultJavaSSLFactory',
        'DB_USERNAME': 'medication_runtime', 'DB_PASSWORD': credentials['runtimePassword'],
        'MIGRATION_DB_USERNAME': 'medication_migrator', 'MIGRATION_DB_PASSWORD': credentials['migrationPassword'],
        'JWT_SECRET': credentials['jwtSecret'], 'DATA_ENCRYPTION_KEY': credentials['dataEncryptionKey'],
        'PUBLIC_APP_URL': deployment['publicOrigin'],
        'OPERATOR_ALLOWED_NETWORKS': state['operatorIp'] + '/32',
        'PUSH_ENABLED': 'false', 'JOBS_ENABLED': 'true',
        'JAVA_OPTS': '-XX:MaxRAMPercentage=65 -XX:+ExitOnOutOfMemoryError',
        'WEBSITES_CONTAINER_START_TIME_LIMIT': '600',
    }
    settings.update({key: credentials['mail'][key] for key in
                     ('MAIL_HOST', 'MAIL_PORT', 'MAIL_USERNAME', 'MAIL_PASSWORD', 'MAIL_FROM')})
    diagnostic = PRIVATE / 'bootstrap-network.json'
    if diagnostic.exists():
        peer = load('bootstrap-network.json')['peer']
        address = ipaddress.ip_address(peer)
        if not address.is_private:
            settings['TRUSTED_PROXY_PATTERN'] = re.escape(peer)
    return settings


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('phase', choices=['bootstrap', 'application', 'finalize'])
    phase = parser.parse_args().phase
    state = load('manifest.json')
    if state.get('deploymentStrategy', 'app-service') != 'app-service':
        raise SystemExit('The private manifest does not select App Service; publication refused.')
    credentials, deployment = load('credentials.json'), outputs()
    origin = deployment['publicOrigin']
    if phase == 'bootstrap':
        settings = {
            'BOOTSTRAP_DB_HOST': deployment['postgresHost'],
            'BOOTSTRAP_DB_OPERATOR': credentials['postgresAdminLogin'],
            'BOOTSTRAP_DB_OPERATOR_PASSWORD': credentials['postgresAdminPassword'],
            'BOOTSTRAP_MIGRATION_PASSWORD': credentials['migrationPassword'],
            'BOOTSTRAP_RUNTIME_PASSWORD': credentials['runtimePassword'],
            'WEBSITES_CONTAINER_START_TIME_LIMIT': '600',
        }
        artifact = PRIVATE / 'database-bootstrap.jar'
    elif phase == 'application':
        settings = runtime_settings(state, deployment, credentials)
        settings.update(BOOTSTRAP_ADMIN_EMAIL=credentials['adminEmail'], BOOTSTRAP_ADMIN_PASSWORD=credentials['adminPassword'])
        artifact = ROOT / 'target/smart-medication-app-0.0.1-SNAPSHOT.jar'
    else:
        wait_ready(origin)
        health = json.loads(request(origin, '/actuator/health'))
        if health.get('status') != 'UP':
            raise SystemExit('Application health is not UP; refusing public access.')
        login = json.loads(request(origin, '/auth/admin-login',
                         {'email': credentials['adminEmail'], 'password': credentials['adminPassword']}))
        # Tokens stay in memory and the deployment's test session is explicitly revoked.
        token = login.get('accessToken')
        if not token:
            raise SystemExit('Operator login failed; refusing public access.')
        try:
            request(origin, '/api/admin/platform/overview', token=token)
            request(origin, '/api/reference-data/egypt-care', token=token)
        finally:
            request(origin, '/auth/logout', data={}, token=token)
        settings = runtime_settings(state, deployment, credentials)
        replace_settings(state, settings)
        # Require readiness after a restart, not a response from the old worker.
        az('webapp', 'restart', '-g', state['resourceGroup'], '-n', state['appName'])
        time.sleep(10)
        wait_ready(origin)
        current = az('webapp', 'config', 'appsettings', 'list', '-g', state['resourceGroup'], '-n', state['appName'])
        if any(item['name'].startswith('BOOTSTRAP_') for item in current):
            raise SystemExit('Temporary bootstrap settings still present; refusing public access.')
        az('webapp', 'config', 'access-restriction', 'remove', '-g', state['resourceGroup'], '-n', state['appName'],
           '--rule-name', 'initial-operator-access')
        az('webapp', 'config', 'access-restriction', 'set', '-g', state['resourceGroup'], '-n', state['appName'],
           '--default-action', 'Allow')
        state.update(status='live staging; physical device beta QA pending', publicOrigin=origin)
        save('manifest.json', state)
        print('Public staging API enabled. Operator routes remain limited to the configured operator IP.')
        print(origin)
        return
    if not artifact.is_file():
        raise SystemExit('Build the required artifact first.')
    replace_settings(state, settings)
    az('webapp', 'log', 'config', '-g', state['resourceGroup'], '-n', state['appName'], '--docker-container-logging', 'filesystem')
    print('Deploying ' + phase + ' JAR using Azure identity, with SCM basic authentication disabled.', flush=True)
    az('webapp', 'deploy', '-g', state['resourceGroup'], '-n', state['appName'], '--type', 'jar',
       '--src-path', str(artifact), '--async', 'true', '--track-status', 'false')
    wait_ready(origin, bootstrap=phase == 'bootstrap')
    if phase == 'bootstrap':
        lines = request(origin, '/__deployment/network').decode().splitlines()
        if len(lines) < 2:
            raise SystemExit('Missing managed proxy diagnostic; inspect before publishing.')
        peer = str(ipaddress.ip_address(lines[0]))
        forwarded = lines[1].split(',')[-1].strip()
        client = forwarded.split(':')[0] if '.' in forwarded else forwarded
        if client != state['operatorIp']:
            raise SystemExit('Unexpected managed client address; inspect proxy configuration before publishing.')
        save('bootstrap-network.json', {'peer': peer, 'forwardedClient': forwarded})
        spoof = request(origin, '/__deployment/network', extra_headers={
            'X-Forwarded-For': '198.51.100.15', 'X-Client-IP': '198.51.100.15',
        }).decode().splitlines()
        actual = spoof[1].split(',')[-1].strip() if len(spoof) > 1 else ''
        if actual.split(':')[0] != state['operatorIp']:
            raise SystemExit('The platform did not append the real client to the proxy chain; public access refused.')
        print('Managed client forwarding verified. No database credentials exposed over HTTP.')
    else:
        print('Flyway, production configuration and runtime-role guards passed startup.')


if __name__ == '__main__':
    try:
        main()
    except urllib.error.HTTPError as error:
        raise SystemExit('HTTP check failed with status ' + str(error.code) + '; no response body or credentials printed.')
