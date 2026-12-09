#!/usr/bin/env python3
"""Create private, reusable staging deployment inputs without printing credentials."""
import base64
import argparse
import ipaddress
import json
import os
from pathlib import Path
import secrets
import subprocess
import urllib.request

ROOT = Path(__file__).resolve().parents[2]
PRIVATE = ROOT / '.local-build' / 'azure-staging'


def write_private(path, value):
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    with os.fdopen(fd, 'w') as output:
        json.dump(value, output, indent=2)
        output.write('\n')


def read_env(path):
    values = {}
    for raw in path.read_text().splitlines():
        line = raw.strip()
        if not line or line.startswith('#'):
            continue
        key, separator, value = line.partition('=')
        if separator:
            value = value.strip()
            if len(value) > 1 and value[0] == value[-1] and value[0] in ('"', "'"):
                value = value[1:-1]
            values[key.strip()] = value
    return values


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--vm', action='store_true', help='Prepare the reviewed Belgium VM alternative')
    args = parser.parse_args()
    if PRIVATE.exists():
        raise SystemExit('Private deployment directory already exists; refusing to replace deployment keys.')
    mail = read_env(ROOT / '.local-build' / 'dawak-azure-mail.env')
    if not all(mail.get(key) for key in ('MAIL_HOST', 'MAIL_PORT', 'MAIL_USERNAME', 'MAIL_PASSWORD', 'MAIL_FROM')):
        raise SystemExit('Complete the private SMTP configuration first.')
    with urllib.request.urlopen('https://api.ipify.org', timeout=15) as response:
        operator_ip = str(ipaddress.IPv4Address(response.read().decode().strip()))
    PRIVATE.mkdir(mode=0o700, parents=True)
    suffix = secrets.token_hex(4)
    location = 'belgiumcentral' if args.vm else 'francecentral'
    region = 'belgium' if args.vm else 'france'
    prefix = 'dawak-staging-' + suffix + ('-be' if args.vm else '-fr')
    manifest = {
        'resourceGroup': 'rg-dawak-staging-' + region, 'location': location,
        'appName': prefix, 'planName': prefix + '-plan', 'postgresName': prefix + '-pg',
        'operatorIp': operator_ip, 'suffix': suffix,
        'deploymentStrategy': 'vm-containers' if args.vm else 'app-service',
        'status': 'prepared; not deployed',
    }
    credentials = {
        'postgresAdminLogin': 'dawakoperator',
        'postgresAdminPassword': secrets.token_urlsafe(36),
        'migrationPassword': secrets.token_urlsafe(36),
        'runtimePassword': secrets.token_urlsafe(36),
        'jwtSecret': secrets.token_urlsafe(64),
        'dataEncryptionKey': base64.b64encode(secrets.token_bytes(32)).decode(),
        'adminEmail': mail['MAIL_FROM'],
        'adminPassword': 'Aa1!' + secrets.token_urlsafe(32),
        'mail': mail,
    }
    parameters = {
        '$schema': 'https://schema.management.azure.com/schemas/2019-04-01/deploymentParameters.json#',
        'contentVersion': '1.0.0.0',
        'parameters': {key: {'value': value} for key, value in {
            'location': 'francecentral', 'suffix': suffix, 'operatorIp': operator_ip,
            'namePrefix': prefix, 'postgresName': manifest['postgresName'], 'databaseZone': '',
            'postgresAdminLogin': credentials['postgresAdminLogin'],
            'postgresAdminPassword': credentials['postgresAdminPassword'],
        }.items()},
    }
    write_private(PRIVATE / 'manifest.json', manifest)
    write_private(PRIVATE / 'credentials.json', credentials)
    if args.vm:
        key = PRIVATE / 'vm-ssh-key'
        subprocess.run(['ssh-keygen', '-q', '-t', 'ed25519', '-N', '', '-f', str(key)], check=True)
        manifest.update(vmName=prefix + '-vm', storageAccount='dawakbackup' + suffix)
        # The initial file is private already; update without regenerating any secrets.
        (PRIVATE / 'manifest.json').write_text(json.dumps(manifest, indent=2) + '\n')
        vm_parameters = {key: {'value': value} for key, value in {
            'location': location, 'namePrefix': prefix, 'operatorIp': operator_ip,
            'sshPublicKey': (PRIVATE / 'vm-ssh-key.pub').read_text().strip(),
            'storageAccountName': manifest['storageAccount'], 'availabilityZone': '2',
        }.items()}
        write_private(PRIVATE / 'vm-parameters.json', {
            '$schema': parameters['$schema'], 'contentVersion': '1.0.0.0', 'parameters': vm_parameters})
    else:
        write_private(PRIVATE / 'parameters.json', parameters)
    print('Private staging configuration prepared with mode 0600; no credentials printed.')
    print('Region: ' + location + '; resource group: ' + manifest['resourceGroup'])


if __name__ == '__main__':
    main()
