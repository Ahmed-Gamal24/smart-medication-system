#!/usr/bin/env python3
"""Check the packaged runtime against OSV using Maven coordinates only."""

import argparse
import datetime
import hashlib
import io
import json
import re
import sys
import urllib.request
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path


def request_json(url, payload):
    request = urllib.request.Request(
        url,
        data=json.dumps(payload).encode(),
        headers={"Content-Type": "application/json", "User-Agent": "smart-medication-audit/1"},
    )
    with urllib.request.urlopen(request, timeout=60) as response:
        return json.load(response)


def inventory(archive, repository):
    candidates = {}
    for path in repository.rglob("*.jar"):
        candidates.setdefault(path.name, []).append(path)
    libraries = []
    with zipfile.ZipFile(archive) as application:
        names = sorted(
            name for name in application.namelist()
            if name.startswith("BOOT-INF/lib/") and name.endswith(".jar")
        )
        if not names or len(names) != len(set(names)):
            raise ValueError("Expected a Spring Boot JAR with unique runtime libraries.")
        for name in names:
            filename = Path(name).name
            digest = hashlib.sha256(application.read(name)).hexdigest()
            matches = set()
            for path in candidates.get(filename, []):
                parts = path.relative_to(repository).parts
                if len(parts) < 4:
                    continue
                group, artifact, version = ".".join(parts[:-3]), parts[-3], parts[-2]
                if (filename != artifact + "-" + version + ".jar"
                        and not filename.startswith(artifact + "-" + version + "-")):
                    continue
                if hashlib.sha256(path.read_bytes()).hexdigest() == digest:
                    matches.add((group, artifact, version))
            # Boot injects this tool into the executable JAR; it is not a direct dependency.
            if not matches and re.fullmatch(r"spring-boot-jarmode-tools-[0-9.]+\.jar", filename):
                group, artifact = "org.springframework.boot", "spring-boot-jarmode-tools"
                version = filename[len(artifact) + 1:-4]
                url = ("https://repo.maven.apache.org/maven2/org/springframework/boot/"
                       f"{artifact}/{version}/{artifact}-{version}.pom")
                with urllib.request.urlopen(url, timeout=30) as response:
                    pom = ET.fromstring(response.read())
                ns = {"p": "http://maven.apache.org/POM/4.0.0"}
                if (pom.findtext("p:groupId", namespaces=ns) != group
                        or pom.findtext("p:artifactId", namespaces=ns) != artifact
                        or pom.findtext("p:version", namespaces=ns) != version):
                    raise ValueError("Unexpected metadata for the injected Boot tool.")
                with urllib.request.urlopen(url[:-4] + ".jar", timeout=60) as response:
                    if hashlib.sha256(response.read()).hexdigest() != digest:
                        raise ValueError("Injected Boot tool differs from the published artifact.")
                matches.add((group, artifact, version))
            if len(matches) != 1:
                raise ValueError(f"Cannot uniquely identify {filename}; no libraries may be omitted.")
            group, artifact, version = matches.pop()
            libraries.append({"file": filename, "package": f"{group}:{artifact}",
                              "version": version, "sha256": digest})
    return libraries


def audit(libraries):
    findings = []
    for offset in range(0, len(libraries), 100):
        batch = libraries[offset:offset + 100]
        response = request_json("https://api.osv.dev/v1/querybatch", {"queries": [
            {"package": {"ecosystem": "Maven", "name": lib["package"]},
             "version": lib["version"]} for lib in batch
        ]})
        if not isinstance(response, dict):
            raise ValueError("Invalid OSV response; audit cannot pass.")
        results = response.get("results")
        if not isinstance(results, list) or len(results) != len(batch):
            raise ValueError("Incomplete OSV response; audit cannot pass.")
        for library, result in zip(batch, results):
            if not isinstance(result, dict) or result.get("next_page_token"):
                raise ValueError("Incomplete/paginated OSV result; audit cannot pass.")
            vulnerabilities = result.get("vulns", [])
            if not isinstance(vulnerabilities, list) or any(
                not isinstance(item, dict) or not isinstance(item.get("id"), str)
                or not item["id"] for item in vulnerabilities
            ):
                raise ValueError("Invalid OSV vulnerability result; audit cannot pass.")
            if vulnerabilities:
                findings.append({**library, "advisories": [item["id"] for item in vulnerabilities]})
    return findings


def main():
    root = Path(__file__).resolve().parent.parent
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--jar", type=Path,
                        default=root / "target/smart-medication-app-0.0.1-SNAPSHOT.jar")
    parser.add_argument("--repository", type=Path, default=Path.home() / ".m2/repository")
    parser.add_argument("--output", type=Path, default=root / "target/backend-dependency-audit.json")
    args = parser.parse_args()
    archive_bytes = args.jar.read_bytes()
    libraries = inventory(io.BytesIO(archive_bytes), args.repository)
    findings = audit(libraries)
    report = {"checkedAt": datetime.datetime.now(datetime.timezone.utc).isoformat(),
              "jarSha256": hashlib.sha256(archive_bytes).hexdigest(),
              "source": "https://api.osv.dev/v1/querybatch",
              "scope": "Packaged BOOT-INF/lib Maven libraries; excludes build tools and images",
              "libraries": libraries, "findings": findings}
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(report, indent=2) + "\n")
    print(f"Checked {len(libraries)} packaged runtime libraries; {len(findings)} affected libraries.")
    for finding in findings:
        print(f"  {finding['package']}:{finding['version']}: {', '.join(finding['advisories'])}")
    print(f"Report: {args.output}")
    return 1 if findings else 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except (OSError, ValueError, ET.ParseError, zipfile.BadZipFile) as error:
        print(f"Runtime audit failed: {error}", file=sys.stderr)
        sys.exit(2)
