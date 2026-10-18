#!/usr/bin/env python3
"""Check every packaged 64-bit native library's static 16 KB ELF alignment."""

import argparse
import hashlib
import io
import json
import os
import re
import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path

PAGE_SIZE = 16384


def verify_headers(output):
    loads, relro = [], []
    for line in output.splitlines():
        fields = line.split()
        if not fields or fields[0] not in ("LOAD", "GNU_RELRO"):
            continue
        if len(fields) < 8:
            raise ValueError("Incomplete ELF program header.")
        segment = {"offset": int(fields[1], 16), "address": int(fields[2], 16),
                   "size": int(fields[5], 16), "alignment": int(fields[-1], 16),
                   "writable": "W" in "".join(fields[6:-1])}
        (loads if fields[0] == "LOAD" else relro).append(segment)
    if not loads:
        raise ValueError("No ELF LOAD segments were found.")
    for segment in loads:
        alignment = segment["alignment"]
        if alignment < PAGE_SIZE or alignment & (alignment - 1):
            raise ValueError("A LOAD segment is not aligned to at least 16 KB.")
        if segment["address"] % PAGE_SIZE != segment["offset"] % PAGE_SIZE:
            raise ValueError("LOAD file offset and virtual address are not page-congruent.")
    for segment in relro:
        end = segment["address"] + segment["size"]
        protected_end = ((end + PAGE_SIZE - 1) // PAGE_SIZE) * PAGE_SIZE
        if segment["size"] and end != protected_end:
            # A separate RELRO-only LOAD can end within a page safely. Shared writable
            # data after RELRO must not overlap the page the linker makes read-only.
            for load in loads:
                if (load["writable"] and load["address"] < protected_end
                        and load["address"] + load["size"] > end):
                    raise ValueError("RELRO page protection overlaps subsequent writable data.")
    return {"loadSegments": len(loads), "relroSegments": len(relro)}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("apk", type=Path)
    parser.add_argument("--readelf", type=Path, help="NDK llvm-readelf executable")
    parser.add_argument("--output", type=Path)
    args = parser.parse_args()
    readelf = args.readelf
    if not readelf:
        sdk = os.environ.get("ANDROID_HOME") or os.environ.get("ANDROID_SDK_ROOT")
        if not sdk:
            raise ValueError("Set ANDROID_HOME or pass --readelf /path/to/llvm-readelf.")
        candidates = list((Path(sdk) / "ndk/27.1.12297006/toolchains/llvm/prebuilt").glob(
            "*/bin/llvm-readelf"
        ))
        if len(candidates) != 1:
            raise ValueError("Cannot uniquely locate the required NDK llvm-readelf.")
        readelf = candidates[0]
    libraries = []
    archive_bytes = args.apk.read_bytes()
    with zipfile.ZipFile(io.BytesIO(archive_bytes)) as archive, tempfile.TemporaryDirectory(prefix="medication-elf-") as work:
        names = [name for name in archive.namelist() if name.startswith("lib/") and name.endswith(".so")]
        if not names or len(names) != len(set(names)):
            raise ValueError("Expected unique packaged native libraries.")
        for name in sorted(names):
            match = re.fullmatch(r"lib/(arm64-v8a|x86_64)/([A-Za-z0-9_.+-]+\.so)", name)
            if not match:
                raise ValueError(f"Unexpected native library architecture/path: {name}")
            binary = archive.read(name)
            expected_machine = 183 if match[1] == "arm64-v8a" else 62
            if (len(binary) < 64 or binary[:6] != b"\x7fELF\x02\x01"
                    or int.from_bytes(binary[18:20], "little") != expected_machine):
                raise ValueError(f"Not a matching little-endian 64-bit ELF library: {name}")
            path = Path(work) / match[2]
            path.write_bytes(binary)
            result = subprocess.run([str(readelf), "--program-headers", "--wide", str(path)],
                                    capture_output=True, text=True, timeout=30, check=True)
            try:
                details = verify_headers(result.stdout)
            except ValueError as error:
                raise ValueError(f"{name}: {error}") from error
            libraries.append({"file": name, "sha256": hashlib.sha256(binary).hexdigest(), **details})
            path.unlink()
    output = args.output or args.apk.with_name(args.apk.name + ".native-alignment.json")
    output.write_text(json.dumps({"apkSha256": hashlib.sha256(archive_bytes).hexdigest(),
                                 "pageBytes": PAGE_SIZE, "libraries": libraries,
                                 "scope": "Static LOAD/RELRO checks; device runtime QA remains required"},
                                indent=2) + "\n")
    print(f"16 KB ELF LOAD/RELRO checks passed for {len(libraries)} native libraries. Report: {output}")


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, zipfile.BadZipFile, subprocess.SubprocessError) as error:
        print(f"Native alignment verification failed: {error}", file=sys.stderr)
        sys.exit(1)
