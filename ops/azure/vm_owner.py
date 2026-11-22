#!/usr/bin/env python3
"""Open the private owner dashboard through the pinned SSH connection."""
import argparse
import ipaddress
import json
import socket
import time
import urllib.request

from common import PRIVATE, az, load, save
from vm import env_file
from vm_verify import request, tunnel


def refresh_operator_ip():
    """Replace only the existing SSH rule's source with this network's public /32."""
    state = load('manifest.json')
    if state.get('deploymentStrategy') != 'vm-containers':
        raise SystemExit('Owner SSH access requires the VM deployment strategy.')
    try:
        with urllib.request.urlopen('https://api.ipify.org', timeout=15) as response:
            current = ipaddress.IPv4Address(response.read().decode().strip())
    except (OSError, ValueError):
        raise SystemExit('Could not detect your public IPv4 address; SSH access was not changed.') from None
    if not current.is_global:
        raise SystemExit('Public IPv4 detection returned a non-public address; SSH access was not changed.')
    resource = ['--resource-group', state['resourceGroup'], '--nsg-name', state['appName'] + '-nsg',
                '--name', 'operator-ssh']
    rule = az('network', 'nsg', 'rule', 'show', *resource)
    if any(rule.get(key) != value for key, value in {
        'access': 'Allow', 'direction': 'Inbound', 'protocol': 'Tcp',
        'destinationPortRange': '22', 'sourcePortRange': '*',
        'destinationAddressPrefix': '*', 'priority': 100,
    }.items()):
        raise SystemExit('The existing SSH rule does not match this deployment; no access was changed.')
    source = str(current) + '/32'
    if rule.get('sourceAddressPrefix') != source:
        print('Updating Azure SSH access for this network only...', flush=True)
        rule = az('network', 'nsg', 'rule', 'update', *resource, '--source-address-prefixes', source)
        if rule.get('sourceAddressPrefix') != source:
            raise SystemExit('Azure did not confirm the expected single-address SSH rule.')
    state['operatorIp'] = str(current)
    save('manifest.json', state)
    if (PRIVATE / 'vm-parameters.json').is_file():
        parameters = load('vm-parameters.json')
        parameters['parameters']['operatorIp']['value'] = str(current)
        save('vm-parameters.json', parameters)
    print('SSH access is restricted to your current public IPv4 address. '
          'Azure may take a short time to apply the change.', flush=True)


def monitor_tunnel(origin):
    port = int(origin.rsplit(':', 1)[1])
    while True:
        time.sleep(2)
        try:
            with socket.create_connection(('127.0.0.1', port), timeout=1):
                pass
        except OSError:
            raise SystemExit('Owner connection was lost. Run vm_owner.py again; '
                             'add --refresh-ip if your network changed.') from None


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--port', type=int, default=18080)
    parser.add_argument('--refresh-ip', action='store_true',
                        help='Use Azure sign-in to restrict SSH access to this network\'s current public IPv4')
    args = parser.parse_args()
    if not 1024 < args.port < 65536:
        raise SystemExit('Choose a local port from 1025 to 65535')
    if args.refresh_ip:
        refresh_operator_ip()
    credentials = load('credentials.json')
    path = PRIVATE / 'owner-login.env'
    env_file(path, {'ADMIN_EMAIL': credentials['adminEmail'], 'ADMIN_PASSWORD': credentials['adminPassword']})
    try:
        print('Connecting privately to Azure. Please wait...', flush=True)
        with tunnel(args.port) as origin:
            try:
                if json.loads(request(origin, '/readyz')).get('status') != 'UP':
                    raise ValueError('Application not ready')
            except (OSError, ValueError):
                raise SystemExit('The SSH connection opened, but the private application is not ready. '
                                 'Check the VM application before signing in.') from None
            print('Owner dashboard: ' + origin + '/admin/', flush=True)
            print('New staging login is stored privately at: ' + str(path), flush=True)
            print('Keep this terminal open. Ctrl+C closes the private connection.', flush=True)
            monitor_tunnel(origin)
    except KeyboardInterrupt:
        print('\nOwner connection closed. Cloud services remain running.')


if __name__ == '__main__':
    main()
