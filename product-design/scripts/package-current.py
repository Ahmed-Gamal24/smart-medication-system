"""Package the current mobile UI review. No hosting, accounts or secrets are copied."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
from hashlib import sha256
import json

DESIGN = Path(__file__).resolve().parents[1]
ROOT = DESIGN.parent
OUT = ROOT / '.local-build/dawak-current-product-design.zip'
FILES = ['index.html', 'app.html', 'catalog.css', 'catalog.js', 'screen-catalog.js',
         'version.js', 'screens.json', 'platform.html', 'README.md', 'HANDOFF.md']
TREES = ['current', 'assets/fonts', 'native-reference', 'account-pages']

def main():
    hashes = json.loads((DESIGN / 'current/source-hashes.json').read_text())
    for name, digest in hashes.items():
        source = ROOT / name
        if not source.is_file() or sha256(source.read_bytes()).hexdigest() != digest:
            raise SystemExit('Export is stale. Rebuild current UI: ' + name)
    files = {name: DESIGN / name for name in FILES}
    for tree in TREES:
        for p in (DESIGN / tree).rglob('*'):
            if p.is_file():
                files[p.relative_to(DESIGN).as_posix()] = p
    for tree in ['src', 'modules/medication-reminders']:
        for p in (ROOT / 'mobile' / tree).rglob('*'):
            if any(part in {'build', '.gradle', '.cxx', 'node_modules'} for part in p.relative_to(ROOT / 'mobile').parts):
                continue
            if p.is_file() and (p.suffix in {'.ts','.tsx','.js','.java','.kt','.json','.xml','.gradle'}):
                files['source-reference/' + p.relative_to(ROOT / 'mobile').as_posix()] = p
    files['source-reference/App.tsx'] = ROOT / 'mobile/App.tsx'
    for name, p in files.items():
        if not p.is_file() or any(part.startswith('.') for part in Path(name).parts):
            raise SystemExit('Missing or disallowed file: ' + name)
    if not (DESIGN / 'current/provenance.json').is_file():
        raise SystemExit('Run build-current.mjs first')
    manifest = {name: sha256(p.read_bytes()).hexdigest() for name,p in sorted(files.items())}
    OUT.parent.mkdir(parents=True,exist_ok=True)
    with ZipFile(OUT, 'w', ZIP_DEFLATED) as z:
        for name,p in sorted(files.items()):
            z.write(p, 'dawak-product-design/' + name)
        z.writestr('dawak-product-design/file-manifest.json',json.dumps(manifest,indent=2))
    with ZipFile(OUT) as z:
        if z.testzip() is not None or len(z.namelist()) != len(files)+1:
            raise SystemExit('Archive integrity check failed')
    print(json.dumps({'archive':str(OUT),'files':len(files)+1,'bytes':OUT.stat().st_size,
                      'sha256':sha256(OUT.read_bytes()).hexdigest()},indent=2))

if __name__ == '__main__':
    main()
