# Azure VM staging fallback

Status on 22 November 2026: **prepared, not deployed**. The owner approved France, but
App Service B1 quota and affordable VM allocation are blocked there. A read-only ARM
validation passed for Belgium Central zone 2; its region/cost change is awaiting approval.
Passing validation does not reserve capacity or prove that the application works live.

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

This is one host without high availability. Its operator owns Ubuntu/package updates,
container image updates, database upgrades, disk monitoring, certificate renewal and
backup recovery. The OS disk is retained when the VM is deleted. It still costs money
until explicitly deleted. Do not confuse VM shutdown with deallocation.

## Private preparation

Retain the existing `.local-build/azure-staging/credentials.json`; never regenerate JWT,
database or encryption secrets while changing infrastructure. The old development
`.local-build/dawak-owner.env` is not an input. Keep all local state and SSH/backup
identities outside Git, with directory mode 0700 and sensitive file mode 0600.

After explicit region approval, update the private manifest and `vm-parameters.json`
consistently. The manifest selects `deploymentStrategy: vm-containers`; the parameters
provide `location`, `namePrefix`, `operatorIp`, `sshPublicKey`, `storageAccountName` and
`availabilityZone`. The template accepts France and Belgium and defaults to zone 2.
Use a distinct target resource group/name prefix when moving regions. Register
`Microsoft.Compute`, `Microsoft.Network` and `Microsoft.Storage` first.

Generate an Ed25519 operator SSH key locally in `vm-ssh-key` (public half `.pub`). Generate
an age backup identity **locally**, using an authenticated official age release or your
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

## Required release gates — still pending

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

Public API exposure, backup upload/restore, automatic restart behavior and real-device
QA have **not yet passed**. Do not describe this configuration as a completed deployment.

## Owner access and Android preview

Use the private `vm-outputs.json` for the actual public IP and DNS name. From the allowed
operator network, open an SSH tunnel using `vm-ssh-key`, strict checking and the pinned
`vm-known-hosts`, forwarding local port 18080 to `127.0.0.1:8080` on the host. Open
`http://localhost:18080/admin/`; use the newly generated staging administrator credentials
from private state. A changed operator IP requires an NSG/storage firewall update through
Azure management, not opening SSH/admin access to everyone.

After the release gates pass, build the remote preview APK with the actual HTTPS origin
in both `EXPO_PUBLIC_API_URL` and `EXPO_PUBLIC_ACCOUNT_ORIGIN`, following
[mobile_preview.md](mobile_preview.md). No secret belongs in `EXPO_PUBLIC_*`. This preview
is separate from the existing laptop-connected local APK. It does not publish the app
to Google Play, configure push providers or prove physical-device alarm behavior.
