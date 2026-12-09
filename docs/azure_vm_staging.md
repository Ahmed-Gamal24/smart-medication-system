# Azure VM beta operations

This is the active beta runbook. The first-deployment status below is dated
22 November; [the 0.8.0 publication record](releases/0.8.0.md) records the subsequent
24 November upgrade through **V19** and APK publication. Use routine updates for the
existing host; provisioning/bootstrap sections are for a separate fresh environment.

Status on 22 November 2026: **live limited beta in Belgium Central, zone 2**, following
explicit owner approval of the region/cost change. France App Service and affordable
VM allocation were blocked for this subscription. The API origin is:

https://dawak-staging-a58269c4-be.belgiumcentral.cloudapp.azure.com

HTTPS, private/public access boundaries, SMTP authentication, database TLS, encrypted
off-host backup readback/restoration and recovery after an Azure VM restart passed.
Local evidence is retained privately under `.local-build/azure-staging/`. A small sample
of seven fresh HTTPS readiness requests from the deployment workstation had a 335.4 ms
median; it is not a load test or a guarantee for Egyptian mobile networks.

## Reviewed topology

One Ubuntu 24.04 LTS `Standard_B2als_v2` VM (2 vCPU, 4 GiB), one 32-GiB Standard SSD OS
disk, one Standard static IPv4 address, and a private Standard LRS Blob backup container.
The verified Belgium base estimate is $37.586 per 730-hour month; estimate $38–39 with a
small beta's backup/transaction usage. Usage, traffic and tax can change the total. There
is no hard spending cap created by this template. Monitor the student credit balance.

Spring Boot, PostgreSQL 18.6 and Caddy run in separate containers. Only HTTP/HTTPS are
public; SSH allows the operator's current IPv4 address only. The app binds to host
loopback, PostgreSQL publishes no port, and JDBC verifies the internal database CA and
`db` hostname. Caddy obtains HTTPS certificates for the actual Azure public DNS name.
The owner dashboard is available through an SSH tunnel, not the public reverse proxy.
Optional [DBeaver desktop database access](database_access.md) uses a separate data-editing
login and one explicitly allowed private database destination, without publishing a port.

This is one host without high availability. Its operator owns Ubuntu/package updates,
container image updates, database upgrades, disk monitoring, certificate renewal and
backup recovery. The OS disk is retained when the VM is deleted. It still costs money
until explicitly deleted. Do not confuse VM shutdown with deallocation.

## Private preparation

Retain the existing `.local-build/azure-staging/credentials.json`; never regenerate JWT,
database or encryption secrets while changing infrastructure. The old development
`.local-build/dawak-owner.env` is not an input. Keep all local state and SSH/backup
identities outside Git, with directory mode 0700 and sensitive file mode 0600.

The current deployment already has private inputs; do not rerun preparation. For a
new, separately approved deployment, `python3 ops/azure/prepare.py --vm` creates fresh
Belgium inputs and an Ed25519 SSH key, refusing an existing private directory. It uses
the private SMTP input described in [azure_staging.md](azure_staging.md).
The manifest selects `deploymentStrategy: vm-containers`; the parameters
provide `location`, `namePrefix`, `operatorIp`, `sshPublicKey`, `storageAccountName` and
`availabilityZone`. The template accepts France and Belgium and defaults to zone 2.
Use a distinct target resource group/name prefix when moving regions. Register
`Microsoft.Compute`, `Microsoft.Network` and `Microsoft.Storage` first.

The operator SSH key is `vm-ssh-key` (public half `.pub`). Generate an age backup
identity **locally**, using an authenticated official age release or your
trusted OS package repository. Do not upload the age identity to the VM:

```bash
umask 077
age-keygen -o .local-build/azure-staging/backup-identity.txt
age-keygen -y .local-build/azure-staging/backup-identity.txt > .local-build/azure-staging/backup-recipient.txt
```

Save another protected copy of the identity and encryption-key history away from the VM
and laptop. Encrypted database backups cannot replace those keys.

## Provision and stage private services

```bash
python3 ops/azure/vm.py provision
# Wait for dawak-staging-vm deployment state Succeeded in the approved resource group.
python3 ops/azure/vm.py access
python3 ops/azure/vm.py stage
```

`access` retrieves the public SSH host key through Azure's authenticated VM Run Command
and pins it locally. It refuses a changed key. Never bypass strict SSH host-key checking
to repair a connection. Wait for cloud-init package installation to finish.

`stage` uploads the previously verified backend JAR, not local database records. Runtime
image builds contain only the JAR and Dockerfile. Java, PostgreSQL and Caddy images are
pulled once and their immutable digests recorded in private `release.json`. Credentials
travel through SCP files; they do not appear in CLI arguments, Git or the image context.

The initial database bootstrap refuses existing roles/database. It creates separate
runtime and migration logins, then the application applies Flyway migrations and runs
Hibernate/production privilege guards. A partial bootstrap requires inspection, not a
password reset or automatic database deletion. This helper is for initial staging;
review an existing deployment's state before reusing it for updates.

## Release gates

The initial deployment passed these gates using:

```bash
python3 ops/azure/vm_verify.py private
python3 ops/azure/vm_verify.py network
python3 ops/azure/vm_recovery.py
python3 ops/azure/vm_verify.py expose
```

The public phase refuses missing private/recovery/network evidence and stops the proxy
if exposure checks fail. The initial private phase verifies the generated administrator;
it is not a routine login test after changing that account's password.

Before starting the public proxy:

1. Verify private `/readyz` and `/actuator/health`, including authenticated SMTP connectivity.
   Authenticate the new staging administrator through the private tunnel, check platform
   overview and Egypt reference data, and revoke the verification login session.
2. Remove `BOOTSTRAP_ADMIN_EMAIL` and `BOOTSTRAP_ADMIN_PASSWORD` from root-owned
   `/opt/dawak/app.env`, recreate the app container, and check readiness again. Never source
   environment files as shell scripts or dump resolved Compose secrets into a terminal.
3. Protect container access to Azure's metadata identity endpoint before exposing public
   application traffic. The host backup process needs identity access; application
   containers do not. Validate the rule after a Docker/host restart.
4. Install the supplied backup service/timer into `/etc/systemd/system`, reload systemd
   and run a backup manually. VM managed identity is scoped to the backup container;
   storage keys and anonymous blob access are disabled. Only the host subnet/operator
   public IP pass the storage network firewall.
5. Fetch an encrypted backup through the verified SSH connection, decrypt it **locally**,
   and restore its dump to a disposable PostgreSQL 18 instance. Verify schema/history,
   role grants and administrator data. Never perform the drill over the live database.
   Only after success enable `dawak-backup.timer` and retain recovery evidence privately.
6. Validate the Caddy configuration and start `docker compose up -d proxy` from root-owned
   `/opt/dawak`. Verify HTTPS certificate/hostname, HTTP redirect, public readiness,
   authentication boundaries and private operator routes, including encoded-path variants.
   Restart the host and recheck services, readiness and backup scheduling.

Backups contain a custom-format database dump plus the configuration/encryption-key
material needed to recover it, all encrypted with the offline age identity's public key.
Only the public recipient is stored on the VM. Daily scheduling is 01:15 UTC plus up to
15 minutes of jitter. Blob lifecycle deletes current objects/versions after 14 days;
soft deletion can retain recoverable objects for another 14 days. These are not immutable
backups. Test recovery periodically and monitor failed backup services and disk use.
The database server certificate expires after 825 days; renew it before then.

Public API exposure, backup upload/restore and automatic restart behavior passed.
Physical-device QA, provider push credentials and store release remain pending. Push is
disabled; already scheduled local medication reminders do not require a push provider.

## Owner access and Android preview

### Routine application updates

Use `vm_update.py` for an existing host; never rerun initial `stage` or bootstrap.
Build the JAR from committed, CI-verified Java sources. The update helper requires a
clean checkout and an encrypted backup restored locally within the previous hour:

The commands below are templates: determine the actual current revision and migration
from the retained release state. The published 0.8.0 baseline is V19; the earlier
V18 → V19 promotion is already complete. Never repeat it as if V18 were still current.

```bash
python3 ops/azure/vm_recovery.py --expected-migration CURRENT_MIGRATION
python3 ops/azure/vm_update.py --expected-current-revision FULL_CURRENT_VM_GIT_SHA --from-migration CURRENT_MIGRATION --to-migration TARGET_MIGRATION
```

The current revision must match root-owned `/opt/dawak/release.json`. The helper pins
the existing Java image, checks uploaded JAR and backup hashes, retains the previous
application image/configuration, and recreates only `app`. Database volumes, PostgreSQL,
Caddy, secrets and infrastructure stay in place. Readiness includes SMTP connectivity.
A failed application/health/migration check restores the previous application image;
forward migrations remain. Review migration compatibility before using this workflow.
Root-only release evidence and rollback files remain in `/opt/dawak/releases/`.

For a reviewed public directory snapshot, use:

```bash
python3 ops/azure/vm_directory.py PATH_TO_REVIEWED_SNAPSHOT --sha256 REVIEWED_FILE_SHA256
python3 ops/azure/vm_directory.py PATH_TO_REVIEWED_SNAPSHOT --sha256 REVIEWED_FILE_SHA256 --apply --publish-new
python3 ops/azure/vm_recovery.py --expected-migration 19
```

The importer validates locally, uploads only the pinned public snapshot and committed
operator code, then runs inside the VM with verified PostgreSQL TLS. The root-only
operator virtual environment installs pinned psycopg 3.3.9. The catalog importer does
not change SSH forwarding. It does not publish PostgreSQL or
upload credentials; the migration password is read from existing root-only `app.env`.
Retain the reviewed source snapshot/hash privately and verify API search/export after
import. Publish the tested, correctly signed APK on the existing website before changing
`MOBILE_PREVIEW_VERSION`/`MOBILE_PREVIEW_VERSION_CODE` in root-owned `app.env`. Recreate
only `app` and verify the public release endpoint after that metadata-only promotion.

From this checkout, run:

```bash
python3 ops/azure/vm_owner.py
```

Keep that terminal open and visit `http://localhost:18080/admin/`. The helper uses the
pinned host identity and opens only a loopback tunnel; it writes the new staging login
to `.local-build/azure-staging/owner-login.env` without printing credentials. The earlier
development owner file is unrelated. Ctrl+C closes only the owner connection; Azure
services keep running. Wait for the helper to print `Owner dashboard:` before opening
the URL. A failed or disconnected tunnel now exits instead of displaying a working link.

If your home network, mobile hotspot, or VPN changes your public IPv4, refresh the
existing SSH allow rule with your Azure sign-in and then connect:

```bash
python3 ops/azure/vm_owner.py --refresh-ip
```

This replaces the existing `operator-ssh` source with your current public IPv4 `/32`;
it never opens SSH or the dashboard to the Internet. It also updates the private VM
deployment inputs. It does not change the Blob storage firewall; update that separately
through Azure management if you need direct operator backup access from the new network.
Azure can take a short time to apply a network-rule change; rerun the command if the
first connection times out. Azure sign-in is only needed for `--refresh-ip`.
If port 18080 is already occupied, close the earlier tunnel or run
`python3 ops/azure/vm_owner.py --port 18081` and use the printed URL.

The HTTPS 0.8.0 preview is already published as recorded in the release notes. For a
subsequent release, after its gates pass, build the remote preview APK with the actual HTTPS origin
in both `EXPO_PUBLIC_API_URL` and `EXPO_PUBLIC_ACCOUNT_ORIGIN`, following
[mobile_preview.md](mobile_preview.md). No secret belongs in `EXPO_PUBLIC_*`. This preview
is separate from the existing laptop-connected local APK. It does not publish the app
to Google Play, configure push providers or prove physical-device alarm behavior.

## Cost control and retiring the beta

Deallocate the VM through Azure when deliberately pausing the beta to stop its compute
charges. Managed disk, static IPv4 and backup storage still incur charges. Starting the
VM again retains its static address and persistent database; verify readiness afterward.
Stopping an application container does not stop VM billing.

Retain the static public IP/DNS label while APKs use this origin. Enhanced DNS reuse scope
failed in Belgium with a missing Azure `sysgen` DNS zone, so this deployment uses the
standard randomly suffixed Azure label. Do not release it while clients still trust it.
When retiring the environment, retain encrypted backups and offline recovery identities,
retire/update the distributed clients, then explicitly review and delete unneeded cloud
resources. A retained OS disk still costs money after VM deletion.
