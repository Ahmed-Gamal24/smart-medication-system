#!/usr/bin/env python3
"""Import a pinned catalog inside the existing VM, retaining SSH/database boundaries.

Dry run is local and read-only. Applying uploads reviewed public data and committed
operator code, never credentials. The migration login stays in root-only VM memory.
"""
import argparse
import hashlib
import json
from pathlib import Path
import re
import subprocess
import sys
import tarfile

from common import PRIVATE, ROOT, load, save
from vm import remote, ssh_options

sys.path.insert(0, str(ROOT / 'ops/directory'))
from import_catalog import validate


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('snapshot', type=Path)
    parser.add_argument('--sha256', required=True, help='Checksum of the reviewed publication subset')
    parser.add_argument('--apply', action='store_true')
    parser.add_argument('--publish-new', action='store_true')
    args = parser.parse_args()
    digest = hashlib.sha256(args.snapshot.read_bytes()).hexdigest()
    if not re.fullmatch('[a-f0-9]{64}', args.sha256) or digest != args.sha256:
        raise SystemExit('Reviewed snapshot checksum mismatch; no changes applied')
    records = validate(json.loads(args.snapshot.read_text()))
    evidence = {'origin': load('vm-outputs.json')['publicOrigin'], 'snapshotSha256': digest,
                'records': len(records), 'mode': 'apply' if args.apply else 'dry-run',
                'publishNew': args.publish_new}
    print(json.dumps(evidence), flush=True)
    if not args.apply:
        return
    if subprocess.check_output(['git', 'status', '--porcelain'], cwd=ROOT).strip():
        raise SystemExit('Commit operator code before applying a live import')
    evidence['operationsRevision'] = subprocess.check_output(
        ['git', 'rev-parse', 'HEAD'], cwd=ROOT, text=True).strip()
    work = PRIVATE / ('catalog-' + digest[:16])
    work.mkdir(mode=0o700, exist_ok=True)
    proposal = work / 'proposal.json'
    proposal.write_text(json.dumps(evidence) + '\n')
    proposal.chmod(0o600)
    archive = work / 'input.tar'
    with tarfile.open(archive, 'w') as output:
        for name in ['ops/directory/catalog.py', 'ops/directory/import_catalog.py',
                     'ops/azure/vm_apply_directory.py', 'src/main/resources/reference-data/egypt-care.json']:
            output.add(ROOT / name, arcname=name)
        output.add(args.snapshot, arcname='snapshot.json')
        output.add(proposal, arcname='proposal.json')
    archive.chmod(0o600)
    values = load('vm-outputs.json')
    upload = 'dawak-catalog-' + digest[:16] + '.tar'
    subprocess.run(['scp', *ssh_options(), str(archive),
                    values['adminUsername'] + '@' + values['publicIp'] + ':' + upload], check=True)
    # No new forwarding permissions or database listener: execute entirely on the VM.
    script = '''set -euo pipefail
sudo -n python3 - "$HOME/UPLOAD" <<'REMOTE'
import pathlib,subprocess,sys,tarfile
p=pathlib.Path('/opt/dawak/catalog-imports/DIGEST')
p.mkdir(mode=0o700,parents=True,exist_ok=True)
allowed={'ops/directory/catalog.py','ops/directory/import_catalog.py','ops/azure/vm_apply_directory.py',
         'src/main/resources/reference-data/egypt-care.json','snapshot.json','proposal.json'}
with tarfile.open(sys.argv[1]) as archive:
    members=archive.getmembers()
    if {m.name for m in members}!=allowed or not all(m.isfile() for m in members):
        raise SystemExit('Unexpected catalog archive contents')
    archive.extractall(p,filter='data')
venv=pathlib.Path('/opt/dawak/operator-python')
with (p/'dependency-install.log').open('a') as log:
    if not (venv/'bin/python').exists():
        subprocess.run(['apt-get','update','-qq'],check=True,stdout=log,stderr=log)
        subprocess.run(['apt-get','install','-y','--no-install-recommends','python3-venv'],check=True,stdout=log,stderr=log)
        subprocess.run(['python3','-m','venv',str(venv)],check=True,stdout=log,stderr=log)
    subprocess.run([str(venv/'bin/python'),'-m','pip','install','--disable-pip-version-check','--no-cache-dir',
                    'psycopg[binary]==3.3.9'],check=True,stdout=log,stderr=log)
subprocess.run([str(venv/'bin/python'),str(p/'ops/azure/vm_apply_directory.py'),str(p)],check=True)
REMOTE
rm -f "$HOME/UPLOAD"
'''.replace('UPLOAD', upload).replace('DIGEST', digest[:16])
    print(remote(script, capture=True), end='')
    result = json.loads(remote('sudo -n cat /opt/dawak/catalog-imports/' + digest[:16] + '/evidence.json\n', capture=True))
    save('directory-import-' + digest[:16] + '.json', result)


if __name__ == '__main__':
    main()
