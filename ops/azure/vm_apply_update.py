#!/usr/bin/env python3
"""Root-only existing-host update engine, uploaded by vm_update.py.

No secret values are printed. Application rollback retains forward schema migrations;
use this only for migrations reviewed as compatible with the previous application.
"""
import fcntl
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import time
import urllib.request

ROOT = Path("/opt/dawak")


def command(*args):
    return subprocess.check_output(args, cwd=ROOT, stderr=subprocess.STDOUT, text=True)


def database_state():
    sql = """SELECT json_build_object(
        'latest',(SELECT max(version::int) FROM flyway_schema_history WHERE success AND version ~ '^[0-9]+$'),
        'failed',(SELECT count(*) FROM flyway_schema_history WHERE NOT success))::text"""
    return json.loads(command("docker", "compose", "exec", "-T", "db", "psql", "-U",
                              "postgres", "-d", "smart_medication_prod", "-XAtc", sql))


def wait_ready():
    deadline = time.monotonic() + 360
    while time.monotonic() < deadline:
        try:
            with urllib.request.urlopen("http://127.0.0.1:8080/actuator/health", timeout=5) as response:
                if json.load(response).get("status") == "UP":
                    return
        except (OSError, ValueError):
            pass
        time.sleep(3)
    raise RuntimeError("Application/database/SMTP health did not recover")


def install(source, target):
    temporary = target.with_name(target.name + ".updating")
    shutil.copyfile(source, temporary)
    temporary.chmod(0o600)
    temporary.replace(target)


def main():
    os.umask(0o077)
    if os.geteuid() != 0:
        raise SystemExit("Root execution on the existing VM is required")
    release = Path(sys.argv[1]).resolve()
    if release.parent != ROOT / "releases":
        raise SystemExit("Release must be within the existing root-owned release directory")
    with (ROOT / ".update.lock").open("w") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        data = json.loads((release / "proposal.json").read_text())
        old = json.loads((ROOT / "release.json").read_text())
        if old["revision"] != data["expectedCurrentRevision"]:
            raise SystemExit("Current application changed; update refused")
        if database_state() != {"latest": data["fromMigration"], "failed": 0}:
            raise SystemExit("Database migration state differs from the reviewed proposal")
        if hashlib.sha256((release / "app.jar").read_bytes()).hexdigest() != data["jarSha256"]:
            raise SystemExit("Uploaded JAR checksum mismatch")
        if not re.fullmatch(r"eclipse-temurin@sha256:[a-f0-9]{64}", old["javaImage"]):
            raise SystemExit("Pinned Java base image required")
        if (ROOT / "last-backup-name.txt").read_text().strip() != data["backup"]["name"]:
            raise SystemExit("Verified backup changed; inspect and reverify before update")
        if hashlib.sha256((ROOT / "last-backup.tar.age").read_bytes()).hexdigest() != data["backup"]["sha256"]:
            raise SystemExit("Verified backup checksum differs")
        if shutil.disk_usage(ROOT).free < 2 * 1024**3:
            raise SystemExit("At least 2 GiB free disk is required")
        if any(line.startswith("BOOTSTRAP_ADMIN_") for line in (ROOT / "app.env").read_text().splitlines()):
            raise SystemExit("Initial administrator bootstrap must already be removed")
        # Save only configuration needed for rollback; never rebuild or replace database/proxy.
        for name in ("release.json", ".env", "app.env"):
            target = release / ("previous-" + name.lstrip("."))
            if target.exists():
                raise SystemExit("This release directory was already attempted; inspect it before retrying")
            install(ROOT / name, target)
        context = release / "runtime-image"
        context.mkdir(mode=0o700)
        try:
            for name in ("Dockerfile", "app.jar"):
                shutil.copyfile(release / name, context / name)
            image = "dawak-backend:" + data["releaseId"]
            build = command("docker", "build", "--pull=false", "--build-arg", "JAVA_IMAGE=" + old["javaImage"],
                            "-t", image, str(context))
            (release / "build.log").write_text(build)
        finally:
            shutil.rmtree(context)
        environment = (ROOT / ".env").read_text()
        if len(re.findall(r"^APP_IMAGE=.*$", environment, re.MULTILINE)) != 1:
            raise SystemExit("Exactly one existing APP_IMAGE setting is required")
        environment = re.sub(r"^APP_IMAGE=.*$", "APP_IMAGE=" + image, environment, flags=re.MULTILINE)
        proposed_env = release / "next-env"
        proposed_env.write_text(environment)
        changed = False
        try:
            install(proposed_env, ROOT / ".env")
            changed = True
            command("docker", "compose", "up", "-d", "--no-deps", "app")
            wait_ready()
            if database_state() != {"latest": data["toMigration"], "failed": 0}:
                raise RuntimeError("Unexpected migration state after update")
            new = {**old, "revision": data["revision"], "jarSha256": data["jarSha256"],
                   "appImage": image, "updatedAt": time.time(), "previousRevision": old["revision"]}
            target = release / "next-release.json"
            target.write_text(json.dumps(new, indent=2) + "\n")
            install(target, ROOT / "release.json")
            install(release / "app.jar", ROOT / "app.jar")
            print("App healthy; additive migrations verified; previous image/configuration retained.")
        except BaseException:
            if changed:
                for source, target in [("previous-env", ".env"), ("previous-app.env", "app.env"),
                                       ("previous-release.json", "release.json")]:
                    install(release / source, ROOT / target)
                command("docker", "compose", "up", "-d", "--no-deps", "app")
                wait_ready()
                print("Previous application restored. Forward migrations retained; inspect private diagnostics.")
            raise


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        # Docker/HTTP diagnostics may contain internal data: save privately, print only the type.
        diagnostic = ROOT / "last-update-error.txt"
        diagnostic.write_text(repr(error) + "\n")
        diagnostic.chmod(0o600)
        raise SystemExit("Update failed (" + type(error).__name__ + "); inspect root-only last-update-error.txt") from None
