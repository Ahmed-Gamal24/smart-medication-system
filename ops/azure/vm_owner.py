#!/usr/bin/env python3
"""Open the private owner dashboard through the pinned SSH connection."""
import argparse
import signal

from common import PRIVATE, load
from vm import env_file
from vm_verify import tunnel


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--port', type=int, default=18080)
    args = parser.parse_args()
    if not 1024 < args.port < 65536:
        raise SystemExit('Choose a local port from 1025 to 65535')
    credentials = load('credentials.json')
    path = PRIVATE / 'owner-login.env'
    env_file(path, {'ADMIN_EMAIL': credentials['adminEmail'], 'ADMIN_PASSWORD': credentials['adminPassword']})
    try:
        with tunnel(args.port) as origin:
            print('Owner dashboard: ' + origin + '/admin/', flush=True)
            print('New staging login is stored privately at: ' + str(path), flush=True)
            print('Keep this terminal open. Ctrl+C closes the private connection.', flush=True)
            while True:
                signal.pause()
    except KeyboardInterrupt:
        print('\nOwner connection closed. Cloud services remain running.')


if __name__ == '__main__':
    main()
