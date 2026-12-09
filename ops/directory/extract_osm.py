#!/usr/bin/env python3
"""Extract candidates and a quality report. This command never writes to a database."""

import argparse
import collections
import datetime as dt
import hashlib
import json
from pathlib import Path
from catalog import normalize, deduplicate

DATASET_URL = "https://download.geofabrik.de/africa/egypt-latest.osm.pbf"


def extract(pbf):
    import osmium

    records, rejected, counts = [], collections.Counter(), collections.Counter()
    tags = osmium.filter.TagFilter(
        *[
            (key, value)
            for key, values in [
                ("amenity", ("doctors", "dentist", "clinic")),
                ("healthcare", ("doctor", "dentist", "clinic")),
            ]
            for value in values
        ]
    )
    processor = (
        osmium.FileProcessor(str(pbf))
        .with_locations("sparse_file_array")
        .with_filter(tags)
    )
    raw_specialties = collections.Counter()
    for obj in processor:
        kind = {"n": "node", "w": "way", "r": "relation"}[obj.type_str()]
        counts[kind] += 1
        raw_specialties[obj.tags.get("healthcare:speciality", "") or "unknown"] += 1
        point = (None, None)
        if kind == "node" and obj.location.valid():
            point = (obj.location.lat, obj.location.lon)
        if kind == "way":
            nodes = [n.location for n in obj.nodes if n.location.valid()]
            if nodes:
                point = (
                    (min(n.lat for n in nodes) + max(n.lat for n in nodes)) / 2,
                    (min(n.lon for n in nodes) + max(n.lon for n in nodes)) / 2,
                )
        record, reason = normalize(
            dict(obj.tags), f"{kind}/{obj.id}", *point, obj.timestamp.isoformat()
        )
        if reason:
            rejected[reason] += 1
        else:
            records.append(record)
    accepted, duplicates = deduplicate(records)
    report = {
        "raw_specialties": dict(raw_specialties),
        "healthcare_objects": dict(counts),
        "rejected": dict(rejected),
        "probable_duplicates_held": duplicates,
        "candidates": len(accepted),
        "with_specialty": sum(bool(r["specialty"]) for r in accepted),
        "with_phone": sum(bool(r["phone"]) for r in accepted),
        "with_address": sum(bool(r["address"]) for r in accepted),
        "with_governorate": sum(bool(r["governorate"]) for r in accepted),
        "with_raw_hours": sum(bool(r["raw_hours"]) for r in accepted),
        "specialties": dict(
            collections.Counter(r["specialty"] or "unknown" for r in accepted)
        ),
    }
    sha = (
        hashlib.file_digest(pbf.open("rb"), "sha256").hexdigest()
        if hasattr(hashlib, "file_digest")
        else digest(pbf)
    )
    return {
        "format": 1,
        "source": "osm",
        "dataset_url": DATASET_URL,
        "dataset_sha256": sha,
        "license": "ODbL-1.0",
        "extracted_at": dt.datetime.now(dt.timezone.utc).isoformat(),
        "report": report,
        "records": accepted,
    }


def digest(path):
    h = hashlib.sha256()
    with path.open("rb") as source:
        for block in iter(lambda: source.read(1024 * 1024), b""):
            h.update(block)
    return h.hexdigest()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("pbf", type=Path)
    parser.add_argument("--output", required=True, type=Path)
    args = parser.parse_args()
    data = extract(args.pbf)
    args.output.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n")
    print(json.dumps(data["report"], ensure_ascii=False, indent=2))
