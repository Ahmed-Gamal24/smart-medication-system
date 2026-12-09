#!/usr/bin/env python3
"""Upload/download one encrypted backup with the host's container-scoped managed identity."""
import argparse
import datetime
import json
from pathlib import Path
import re
import urllib.parse
import urllib.request


def transfer(action, account, name, path):
    if not re.fullmatch(r'[a-z0-9]{3,24}', account):
        raise ValueError('Invalid storage account')
    if not re.fullmatch(r'[a-zA-Z0-9_.-]+\.tar\.age', name):
        raise ValueError('Invalid backup name')
    # Ignore proxy configuration for the link-local Azure identity endpoint.
    identity = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    url = 'http://169.254.169.254/metadata/identity/oauth2/token?api-version=2018-02-01&resource=https%3A%2F%2Fstorage.azure.com%2F'
    with identity.open(urllib.request.Request(url, headers={'Metadata': 'true'}), timeout=15) as response:
        token = json.load(response)['access_token']
    headers = {
        'Authorization': 'Bearer ' + token,
        'x-ms-version': '2023-11-03',
        'x-ms-date': datetime.datetime.now(datetime.timezone.utc).strftime('%a, %d %b %Y %H:%M:%S GMT'),
    }
    body = None
    if action == 'upload':
        body = path.read_bytes()
        headers.update({'x-ms-blob-type': 'BlockBlob', 'If-None-Match': '*'})
    request = urllib.request.Request(
        f'https://{account}.blob.core.windows.net/backups/{urllib.parse.quote(name)}',
        data=body, headers=headers, method='PUT' if action == 'upload' else 'GET')
    with urllib.request.urlopen(request, timeout=180) as response:
        if action == 'download':
            with path.open('xb') as output:
                while chunk := response.read(1024 * 1024):
                    output.write(chunk)
        elif response.status != 201:
            raise RuntimeError('Unexpected backup storage response')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('action', choices=['upload', 'download'])
    parser.add_argument('account')
    parser.add_argument('name')
    parser.add_argument('path', type=Path)
    args = parser.parse_args()
    transfer(args.action, args.account, args.name, args.path)
