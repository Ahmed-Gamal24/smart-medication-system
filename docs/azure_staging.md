# Azure staging deployment

Start with [the active VM runbook](azure_vm_staging.md). The status below records
initial deployment on 22 November 2026; [release 0.8.0](releases/0.8.0.md) records
the later V19 upgrade and Android publication. Earlier allocation attempts are history.

## Active beta: Belgium VM

On 22 November 2026 the owner approved the Belgium Central zone 2 VM alternative.
It is now running the API, PostgreSQL and HTTPS proxy in separate containers:

https://dawak-staging-a58269c4-be.belgiumcentral.cloudapp.azure.com

Verified: public HTTPS/readiness, private administrator authentication/API, SMTP
connectivity (without another test email), database TLS, restricted operator routes,
encrypted Blob backup upload/readback and restoration to a disposable local PostgreSQL
18.6 database. A complete Azure VM restart recovered all three services and the backup
timer; application containers could not reach the VM managed identity endpoint.
Backend verification passed 182 tests and mobile verification passed 87 tests.

The base retail estimate is $37.586 per 730-hour month; allow approximately **$38–39/month**
for a small beta, not a hard cap. No local patient records were uploaded. The unused
France group was empty and submitted for deletion. Follow the [active VM runbook](azure_vm_staging.md)
for owner access, backups, maintenance and Android preview installation. Physical-device
acceptance and store publication are separate release work.

## Earlier App Service alternative — not deployed

This configuration targets a limited graduation-project beta, not a store release. The approved
App Service region was **France Central**, where allocation is currently blocked. All application database traffic stays in one private virtual
network. No local patient records or development owner credentials are uploaded.

Deployment status on 22 November 2026: App Service and the private network were created,
but PostgreSQL allocation failed with `SkuNotAvailable` both with automatic placement
and an explicit zone 2 attempt. No application database was initialized and no live APK
was produced. The unused UAE resource group, App Service plan, network and failed
server records were removed; no App Service plans or PostgreSQL servers remain. A move
to France was approved within the original budget after the owner's network comparison
reported 70 ms for UAE North and 75 ms for France Central. France ARM validation then
reported a B1 App Service quota of zero. A self-service request to raise B1 to one instance
failed with `ResourceNotAvailableForOffer`. A 2-vCPU/4-GiB VM fallback also failed ARM
validation with `SkuNotAvailable`. The resource-SKU API reports location-wide restrictions
for that VM size in France, UAE and Germany; changing its availability zone will not fix
those location-wide restrictions.

A read-only alternative check passed for `Standard_B2als_v2` in **Belgium Central, zone 2**
and Spain Central, zone 2. Belgium's verified base estimate is $37.586/month at 730 hours
($31.536 compute, $2.40 Standard SSD E4, $3.65 static IPv4). Allow approximately **$38–39/month**
for a small beta including encrypted off-host backups and small additional usage; this is
not a spending cap. The owner subsequently approved Belgium, and its VM deployment passed
the live checks listed above. The France App Service alternative remains undeployed.

The remaining sections describe the original **App Service alternative**,
which is blocked for this subscription in France; do not run these commands against a
manifest selecting `vm-containers`.
The commands below describe the prepared deployment procedure; they are not a claim
that the complete cloud application has passed live validation.

Local verification: **182 backend tests passed** on disposable PostgreSQL 18.6;
the separate restricted-operator bootstrap/restart/refusal checks passed; the Bicep
template compiled and ARM validation passed. Actual managed-database initialization,
live API/mail health and the final cloud-connected APK remain unverified until regional
allocation succeeds. The template now delays creating the billed App Service plan
until after successful database allocation.

## Resources and cost

- One App Service Linux B1 plan, Java SE 21, Always On, HTTPS only.
- PostgreSQL Flexible Server 18, Standard_B1ms, 32 GiB P4 storage, seven-day backups,
  no high availability, storage autogrowth disabled, public network access disabled.
- One virtual network with separate delegated application/database subnets and a
  private PostgreSQL DNS zone. No container registry, paid log workspace or VM.
- Existing Brevo SMTP account for account verification and recovery messages.

On 22 November 2026 the France retail estimate for 730 hours was $13.14 for App Service,
$13.87 for database compute and $4.26 for storage. Allow approximately **$32–34/month**
for limited usage including private DNS and small additional usage. This is an estimate,
not a spending cap. Do not assume PostgreSQL free-offer eligibility; it has not been
confirmed for this subscription. Track actual charges in Azure Cost Management and the
student credit balance. Stopping a web app does **not** stop App Service plan charges.

Source: [Azure Retail Prices API](https://prices.azure.com/api/retail/prices). SKU restrictions
are separate from remaining credit and vCPU quota; see [Microsoft's SKU troubleshooting
guide](https://learn.microsoft.com/en-us/azure/azure-resource-manager/troubleshooting/error-sku-not-available).

ARM validation and the capabilities API do not reserve regional compute capacity.
An actual deployment can still fail with `SkuNotAvailable`. Keep the failed deployment
diagnostics privately, check the resulting server state and avoid accumulating unused
plans. An explicit supported availability zone can be tried at the same price. A region
change or a size beyond the approved budget requires reviewing the proposal first.

## Local prerequisites and private files

Install Azure CLI and Bicep, Java 21, Python 3 and Docker for the disposable tests. Sign
in to the intended Azure for Students subscription. On this workstation the isolated CLI
is `.local-tools/azure-cli/bin/az`, and its private authentication directory is
`.local-build/azure-auth`; the helpers use these when no system CLI is available.
Keep Azure CLI tokens and the entire `.local-build/` directory out of Git and Docker.

Prepare `.local-build/dawak-azure-mail.env` with `MAIL_HOST`, `MAIL_PORT`, `MAIL_USERNAME`,
`MAIL_PASSWORD` and the verified sender `MAIL_FROM`. These are raw `KEY=value` lines,
not shell code. The scripts never source the file. The initial staging administrator
uses that verified inbox as the recovery email, with a separately generated password.

```bash
python3 ops/azure/prepare.py
python3 ops/azure/provision.py
```

`prepare.py` refuses an existing deployment directory. It creates stable random names,
database passwords, JWT/encryption keys and the initial administrator credentials in
`.local-build/azure-staging/`, with directory mode 0700 and file mode 0600. Do not run it
again to update a deployment: changing encryption keys would make persisted secrets
unreadable. Store a separate protected backup of these keys and the owner credentials.
Never paste these files into chat or commit them.

`provision.py` compiles [main.bicep](../ops/azure/main.bicep), validates the ARM request,
then submits it asynchronously. Register `Microsoft.Web`, `Microsoft.Network` and
`Microsoft.DBforPostgreSQL` first if they are not registered. Inspect the
`dawak-staging` deployment in resource group `rg-dawak-staging-france`; wait for **Succeeded**.
Errors are saved privately; the helper does not print returned settings or passwords.

## Build and verify before publishing

Run `./mvnw -B verify` using Java 21 against disposable PostgreSQL 18. For a nondefault
Compose project, also set `TEST_POSTGRES_PROJECT` so the backup/restore test uses that
same container. Never point tests at Azure or any real patient database.

```bash
python3 ops/azure/build_bootstrap.py
python3 ops/azure/verify_bootstrap.py
```

The temporary utility uses the exact JDBC driver packaged in the verified backend
artifact. Its test creates a disposable PostgreSQL 18 container, uses a non-superuser
operator with CREATEDB/CREATEROLE, verifies distinct runtime/migration roles, exercises
restart verification and refuses a nonempty application database. The localhost-only
test mode disables TLS only on the disposable loopback connection. Azure connections
always require `sslmode=verify-full` and Java's trusted certificate store.

## Initialize the private database and publish

```bash
python3 ops/azure/publish.py bootstrap
python3 ops/azure/publish.py application
python3 ops/azure/publish.py finalize
```

The first phase deploys a temporary Java utility to the existing App Service. The entire
site is restricted to the deployment operator's public IP while this runs. The utility
initializes the same fixed database/role contract as `ops/bootstrap_database.sql`,
without exposing PostgreSQL or adding another charged host. It provides no database
administration HTTP commands. A temporary network diagnostic verifies the platform's
forwarded client address before the actual application replaces the utility.

The application phase replaces all temporary database-operator settings, deploys the
verified Spring Boot JAR and starts with `prod,azure`. Flyway applies the versioned
schema; Hibernate and the runtime-role guard validate it. Background scheduling/email
workers remain enabled. Push stays disabled until real provider credentials are ready.

The final phase checks readiness, overall health including SMTP connectivity, operator
sign-in, the dashboard API and Egypt reference data. It revokes its test login session,
removes administrator bootstrap values, restarts and checks readiness again. Only then
does it allow public access to the API. SCM remains IP-restricted and Entra-authenticated;
FTP and SCM basic publishing authentication are disabled.

The Azure profile's operator boundary restricts `/admin`, `/auth/admin-login`,
`/api/admin/**`, diagnostic metrics/info and documentation to `OPERATOR_ALLOWED_NETWORKS`.
Normal administrator authentication and audit still apply after this network check.
It uses Tomcat's resolved peer, ignores caller-supplied forwarding headers and strips
source ports so reconnecting does not bypass per-IP authentication limits. Tests exercise
encoded paths, spoofed proxy chains, source ports and unauthorized dashboard access.

The operator can open the public HTTPS origin followed by `/admin/` from the configured
network, using the **new staging** credentials in the private `credentials.json`. The
local development owner file is never read or uploaded. A changed home/VPN public IP
requires updating the operator allowlist and SCM restriction through Azure management;
do not open operator routes to everyone as a workaround.

## APK and trial

Build the `preview` Android variant using the deployed HTTPS origin as
`EXPO_PUBLIC_API_URL` and `EXPO_PUBLIC_ACCOUNT_ORIGIN`. See
[mobile_preview.md](mobile_preview.md) for the build prerequisites. The resulting file
is `mobile/artifacts/smart-medication-preview.apk`, with its integrity/build metadata
alongside it. It uses a separate preview application ID and a local preview signing key.
It does not require Metro, USB forwarding or a running laptop.

Check registration/verification and recovery with the tester's own inbox, doctor review
and patient consent, clinics/search, prescriptions and offline reminders on physical
phones. APK installation and OS alarm/permission behavior require device testing; HTTP
checks do not prove alarms or push delivery. Use synthetic records for the first trial.
Store publishing, provider push setup and broader production readiness are separate work.

## Recovery and shutdown

Use managed PostgreSQL point-in-time recovery into a new server and retain the exact
encryption-key history. Perform a staging restore drill before relying on backups for
real data. Follow the existing [deployment/recovery runbook](deployment.md) for data and
key recovery requirements. Never automatically rerun database bootstrap on an established
application database or silently reset role passwords to repair a failed deployment.

When ending the beta, export any required data and retain encryption keys before deleting
resources. PostgreSQL stop is temporary and storage still costs money; App Service stop
leaves the plan billed. Review and explicitly delete unused staging resources to end
their ongoing charges. Do not delete the resource group as an ordinary stop command.
