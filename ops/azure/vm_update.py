#!/usr/bin/env python3
"""Update only an existing VM's app, preserving its database, proxy and secrets.

Requires a clean checkout and a recent, restored encrypted backup. Initial provisioning
is deliberately separate. The remote helper retains the previous image/configuration
and rolls the application back if readiness or migration checks fail.
"""
import argparse
import hashlib
import json
import re
import shutil
import subprocess
import time

from common import PRIVATE, ROOT, load, save
from vm import remote, ssh_options
from vm_verify import request, transport_checks


def backup_gate(evidence, origin, previous_migration, modified_at, now):
    if (
        evidence.get("origin") != origin
        or evidence.get("restoreChecks", {}).get("latestMigration") != previous_migration
        or evidence.get("restoreChecks", {}).get("failedMigrations") != 0
        or evidence.get("encryptionKeyRetained") is not True
        or not 0 <= now - modified_at <= 3600
    ):
        raise ValueError("A matching backup restored within the last hour is required")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--expected-current-revision", required=True)
    parser.add_argument("--from-migration", type=int, required=True)
    parser.add_argument("--to-migration", type=int, required=True)
    args = parser.parse_args()
    if not re.fullmatch(r"[a-f0-9]{40}", args.expected_current_revision):
        parser.error("Expected a complete current Git revision")
    if not 1 <= args.from_migration <= args.to_migration:
        parser.error("Only additive, forward migrations are supported")
    if subprocess.check_output(["git", "status", "--porcelain"], cwd=ROOT).strip():
        raise SystemExit("Commit or isolate tracked work before deploying")
    revision = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=ROOT, text=True).strip()
    values = load("vm-outputs.json")
    proof = PRIVATE / "vm-recovery-verification.json"
    backup_gate(load(proof.name), values["publicOrigin"], args.from_migration,
                proof.stat().st_mtime, time.time())
    jar = ROOT / "target/smart-medication-app-0.0.1-SNAPSHOT.jar"
    digest = hashlib.sha256(jar.read_bytes()).hexdigest()
    release_id = revision[:12] + "-" + digest[:12]
    work = PRIVATE / ("update-" + release_id)
    work.mkdir(mode=0o700, exist_ok=True)
    work.chmod(0o700)
    for source, name in [(jar, "app.jar"),
                         (ROOT / "ops/azure/runtime.Dockerfile", "Dockerfile"),
                         (ROOT / "ops/azure/vm_apply_update.py", "apply.py")]:
        shutil.copyfile(source, work / name)
        (work / name).chmod(0o600)
    proposal = {"revision": revision, "jarSha256": digest, "releaseId": release_id,
                "expectedCurrentRevision": args.expected_current_revision,
                "fromMigration": args.from_migration, "toMigration": args.to_migration,
                "backup": load(proof.name)["backup"]}
    (work / "proposal.json").write_text(json.dumps(proposal) + "\n")
    (work / "proposal.json").chmod(0o600)
    upload = "dawak-update-" + release_id
    remote("set -e\ninstall -d -m 0700 \"$HOME/" + upload + "\"\n")
    destination = values["adminUsername"] + "@" + values["publicIp"] + ":" + upload + "/"
    subprocess.run(["scp", *ssh_options(), *map(str, sorted(work.iterdir())), destination], check=True)
    script = """set -euo pipefail
sudo -n install -d -m 0700 /opt/dawak/releases/RELEASE_ID
for file in "$HOME"/UPLOAD/*; do
    sudo -n install -o root -g root -m 0600 "$file" /opt/dawak/releases/RELEASE_ID/
done
rm -rf "$HOME/UPLOAD"
sudo -n python3 /opt/dawak/releases/RELEASE_ID/apply.py /opt/dawak/releases/RELEASE_ID
""".replace("RELEASE_ID", release_id).replace("UPLOAD", upload)
    remote(script)
    if json.loads(request(values["publicOrigin"], "/readyz")).get("status") != "UP":
        raise SystemExit("Public readiness failed after local success; inspect proxy")
    transport = transport_checks(values["publicOrigin"])
    save("vm-update-" + release_id + ".json", {
        **proposal, "origin": values["publicOrigin"], "publicReadiness": "UP",
        "transport": transport, "completedAt": time.time(),
    })
    print("Application updated and HTTPS verified. Database/proxy services were retained.")


if __name__ == "__main__":
    main()
