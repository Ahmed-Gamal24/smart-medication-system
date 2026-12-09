# Backend runtime dependency review

The patch configuration below matches `pom.xml`; audit results are dated evidence
from 18 October 2026. The documentation reconciliation did not rerun OSV or certify
current advisory status. Use the repeat commands below before a new release.

The backend uses Spring Boot 4.1.1. Its managed dependency versions still include
Jackson and Tomcat releases with subsequently published advisories. The project
therefore pins compatible patch releases through the parent BOM's version properties:

| Component | Boot 4.1.1 baseline | Project patch |
| --- | --- | --- |
| Jackson 3 BOM | 3.1.5 | 3.1.8 |
| Jackson 2 BOM | 2.21.5 | 2.21.8 |
| Tomcat | 11.0.24 | 11.0.27 |

Both Jackson generations are present in the packaged runtime and require review.
The patch versions are published in Maven Central: [Jackson 3 BOM](https://repo.maven.apache.org/maven2/tools/jackson/jackson-bom/3.1.8/jackson-bom-3.1.8.pom),
[Jackson 2 BOM](https://repo.maven.apache.org/maven2/com/fasterxml/jackson/jackson-bom/2.21.8/jackson-bom-2.21.8.pom)
and [Tomcat](https://repo.maven.apache.org/maven2/org/apache/tomcat/embed/tomcat-embed-core/11.0.27/tomcat-embed-core-11.0.27.pom).

The runtime audit of the original packaged JAR identified five affected libraries
covering ten distinct advisory IDs. These include conditional deserialization denial
of service, polymorphic type validation and path handling in Jackson, and authentication/
authorization issues in Tomcat. A matching version is evidence to patch the dependency;
it does not establish that every affected code path is exposed by this application.
The upstream [Jackson databind advisory](https://github.com/FasterXML/jackson-databind/security/advisories/GHSA-cxp5-3px4-pw24),
[Jackson parser advisory](https://github.com/FasterXML/jackson-core/security/advisories/GHSA-7hhh-6rmp-j9qf)
and [Tomcat security page](https://tomcat.apache.org/security-11.html) describe prerequisites
and fixed releases. The full before/after query results are build evidence, not source files.

On 2026-10-18, the rebuilt JAR passed all 123 backend tests on PostgreSQL 14 and the
OSV audit identified all 109 packaged runtime libraries with no matching advisories.
Six audit-control tests also passed, including missing/ambiguous artifacts, modified
artifact bytes and incomplete/paginated response rejection.

## Repeat the check

Build the executable JAR with Java 21, then run the repository-owned audit with Python 3:

```bash
./mvnw -B -DskipTests package
python3 -m unittest discover -s ops/tests -p 'test_*.py'
python3 ops/audit_backend_dependencies.py
```

The audit inventories every `BOOT-INF/lib` JAR and matches its bytes to Maven cache
coordinates. It independently checks the Boot-injected tooling artifact against Maven
Central. Unknown or ambiguous artifacts, incomplete API responses and paginated results
fail the check; libraries are never silently omitted. With a custom Maven cache, pass
`--repository /absolute/path/to/repository`.

Only Maven package coordinates and versions are sent to the public OSV API. Source code,
database records, credentials and local file paths are not sent. The JSON report at
`target/backend-dependency-audit.json` records the packaged JAR hash, each library hash,
query time and advisory IDs. Exit status 0 means no matching advisories were returned,
1 means affected dependencies were found, and 2 means the audit could not complete.

Backend CI runs the audit after its PostgreSQL 18 verification and retains the report
for seven days. Keep the full integration suite and real HTTP mobile smoke check passing
when changing dependency versions. Remove the patch overrides only after a newer Boot
baseline provides the reviewed versions and the resulting package passes verification.

This check covers packaged Maven libraries. Container base images, JDKs, build plugins
and mobile tooling need their own review. An empty OSV result describes the advisory
database at the recorded time; it is not a guarantee that the application has no vulnerabilities.
