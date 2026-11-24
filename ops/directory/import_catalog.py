#!/usr/bin/env python3
"""Validate a reviewed OSM snapshot; dry run by default, atomic writes only with --apply.
Uses libpq environment variables (PGSERVICE/PGHOST/PGPORT/PGDATABASE/PGUSER/PGPASSFILE).
Never pass a database password on the command line.
"""

import argparse
import datetime as dt
import hashlib
import json
import re
import uuid
from pathlib import Path
from catalog import stable_id, VALID_SPECIALTIES, CATALOG

FIELDS = {
    "id",
    "source_id",
    "source_url",
    "source_updated_at",
    "name",
    "specialty",
    "governorate",
    "governorate_source",
    "area",
    "address",
    "phone",
    "latitude",
    "longitude",
    "raw_hours",
    "raw_specialty",
}


def validate(data):
    if (
        data.get("format") != 1
        or data.get("source") != "osm"
        or data.get("license") != "ODbL-1.0"
    ):
        raise ValueError("Unsupported source, format or license")
    if (
        data.get("dataset_url")
        != "https://download.geofabrik.de/africa/egypt-latest.osm.pbf"
    ):
        raise ValueError("Unsupported dataset URL")
    if not re.fullmatch("[a-f0-9]{64}", data.get("dataset_sha256", "")):
        raise ValueError("Missing dataset SHA256")
    records = data.get("records", [])
    if not 1 <= len(records) <= 50000:
        raise ValueError("Expected 1..50000 reviewed records")
    ids = set()
    limits = {
        "name": 255,
        "specialty": 255,
        "area": 120,
        "address": 500,
        "phone": 40,
        "raw_hours": 1000,
        "raw_specialty": 1000,
        "governorate_source": 120,
    }
    for row in records:
        if set(row) != FIELDS:
            raise ValueError("Unexpected record fields")
        if not re.fullmatch(r"(node|way|relation)/[1-9][0-9]*", row["source_id"]):
            raise ValueError("Invalid source ID")
        if row["id"] != stable_id(row["source_id"]) or row["id"] in ids:
            raise ValueError("Invalid or duplicate stable ID")
        ids.add(row["id"])
        if row["source_url"] != "https://www.openstreetmap.org/" + row["source_id"]:
            raise ValueError("Invalid source URL")
        if any(
            not isinstance(row[k], str) or len(row[k]) > n for k, n in limits.items()
        ):
            raise ValueError("Invalid text fields")
        if not row["name"].strip():
            raise ValueError("Name is required")
        if row["specialty"] and row["specialty"] not in VALID_SPECIALTIES:
            raise ValueError("Unknown specialty")
        if row["governorate"] is not None and row["governorate"] not in {
            o["code"] for o in CATALOG["governorates"]
        }:
            raise ValueError("Unknown governorate")
        if row["phone"] and not re.fullmatch(r"[+0-9() .-]{5,40}", row["phone"]):
            raise ValueError("Invalid phone")
        if not (
            isinstance(row["latitude"], (int, float))
            and isinstance(row["longitude"], (int, float))
            and 22 <= row["latitude"] <= 32
            and 24 <= row["longitude"] <= 37
        ):
            raise ValueError("Invalid Egyptian coordinates")
        if row["source_updated_at"] is not None:
            value = dt.datetime.fromisoformat(
                row["source_updated_at"].replace("Z", "+00:00")
            )
            if value.tzinfo is None:
                raise ValueError("Source timestamp needs timezone")
    return records


def apply(connection, data, publish=False):
    records = validate(data)
    # Serialize catalog imports, preventing concurrent snapshots from overwriting each other.
    with connection.transaction():
        with connection.cursor() as cur:
            cur.execute("SELECT pg_advisory_xact_lock(193779, 1)")
            batch = str(uuid.uuid4())
            cur.execute(
                "INSERT INTO directory_imports(id,source,dataset_url,dataset_sha256,license,record_count,normalization_metadata) VALUES(%s,%s,%s,%s,%s,%s,%s::jsonb)",
                (
                    batch,
                    "osm",
                    data["dataset_url"],
                    data["dataset_sha256"],
                    data["license"],
                    len(records),
                    json.dumps(data.get("enrichment", {})),
                ),
            )
            for row in records:
                cur.execute(
                    "SELECT EXISTS(SELECT 1 FROM users WHERE id=%s UNION ALL SELECT 1 FROM doctor_clinics WHERE id=%s)",
                    (row["id"], row["id"]),
                )
                if cur.fetchone()[0]:
                    raise ValueError(
                        "Reference ID collides with platform account or clinic"
                    )
                cur.execute(
                    "SELECT source_updated_at FROM directory_locations WHERE source=%s AND source_id=%s",
                    ("osm", row["source_id"]),
                )
                previous = cur.fetchone()
                incoming = (
                    dt.datetime.fromisoformat(
                        row["source_updated_at"].replace("Z", "+00:00")
                    )
                    if row["source_updated_at"]
                    else None
                )
                if (
                    previous
                    and previous[0]
                    and (incoming is None or incoming < previous[0])
                ):
                    raise ValueError(
                        "Snapshot contains an older source revision; no changes applied"
                    )
                # Import does not change publication of an existing listing, operator suppression,
                # a verified account link or an operator's grouping of clinic branches.
                cur.execute(
                    """INSERT INTO directory_providers(id,name,specialty,published) VALUES(%s,%s,%s,%s)
                    ON CONFLICT(id) DO UPDATE SET name=excluded.name,specialty=excluded.specialty,updated_at=now()""",
                    (row["id"], row["name"], row["specialty"], publish),
                )
                cur.execute(
                    """INSERT INTO directory_locations(id,provider_id,source,source_id,source_url,source_updated_at,import_id,
                    name,governorate,governorate_source,area,address,phone,latitude,longitude,raw_hours,raw_specialty)
                    VALUES(%s,%s,'osm',%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)
                    ON CONFLICT(source,source_id) DO UPDATE SET source_url=excluded.source_url,
                    source_updated_at=excluded.source_updated_at,import_id=excluded.import_id,
                    name=excluded.name,governorate=excluded.governorate,governorate_source=excluded.governorate_source,area=excluded.area,address=excluded.address,
                    phone=excluded.phone,latitude=excluded.latitude,longitude=excluded.longitude,raw_hours=excluded.raw_hours,raw_specialty=excluded.raw_specialty""",
                    (
                        row["id"],
                        row["id"],
                        row["source_id"],
                        row["source_url"],
                        row["source_updated_at"],
                        batch,
                        row["name"],
                        row["governorate"],
                        row["governorate_source"],
                        row["area"],
                        row["address"],
                        row["phone"],
                        row["latitude"],
                        row["longitude"],
                        row["raw_hours"],
                        row["raw_specialty"],
                    ),
                )
    return batch


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("snapshot", type=Path)
    parser.add_argument("--apply", action="store_true")
    parser.add_argument(
        "--publish-new",
        action="store_true",
        help="Publish new reviewed entries; existing publication state is preserved",
    )
    args = parser.parse_args()
    data = json.loads(args.snapshot.read_text())
    records = validate(data)
    print(
        json.dumps(
            {
                "mode": "apply" if args.apply else "dry-run",
                "records": len(records),
                "snapshot_sha256": hashlib.sha256(
                    args.snapshot.read_bytes()
                ).hexdigest(),
                "new_entries_published": args.publish_new,
            }
        )
    )
    if args.apply:
        import psycopg

        with psycopg.connect("") as conn:
            print("Imported batch:", apply(conn, data, args.publish_new))
