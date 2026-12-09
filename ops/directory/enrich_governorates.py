#!/usr/bin/env python3
"""Assign governorates by point-in-polygon against a pinned, licensed Egypt boundary extract.
Does not geocode patient locations or call a third-party service per search.
"""

import argparse
import collections
import hashlib
import json
from pathlib import Path

# Stable ISO codes in geoBoundaries EGY-ADM1-46179711, not fuzzy name inference.
GOVERNORATES = dict(
    zip(
        "SIN JS ASN BA MT WAD ALX IS SUZ GH FYM BNS MN AST SHG KN LX GZ MNF BH C KB DK DT KFS PTS SHR".split(),
        "north-sinai south-sinai aswan red-sea matrouh new-valley alexandria ismailia suez gharbia faiyum beni-suef minya asyut sohag qena luxor giza monufia beheira cairo qalyubia dakahlia damietta kafr-el-sheikh port-said sharqia".split(),
    )
)
BOUNDARY_SHA256 = "c8b4bb9dc215cf302d030f3e93c0f249ed97e50951f058323346d510ec48886f"
BOUNDARY_URL = "https://media.githubusercontent.com/media/wmgeolab/geoBoundaries/9469f09/releaseData/gbOpen/EGY/ADM1/geoBoundaries-EGY-ADM1.geojson"


def enrich(data, boundary_path):
    from shapely.geometry import shape, Point

    content = boundary_path.read_bytes()
    if hashlib.sha256(content).hexdigest() != BOUNDARY_SHA256:
        raise ValueError(
            "Unexpected boundary version: review the source and ISO mapping before upgrading"
        )
    features = json.loads(content)["features"]
    regions = [
        (
            GOVERNORATES[f["properties"]["shapeISO"].removeprefix("EG-")],
            shape(f["geometry"]),
        )
        for f in features
    ]
    if len(regions) != 27 or len({r[0] for r in regions}) != 27:
        raise ValueError("Expected 27 distinct Egyptian governorates")
    missing = []
    for row in data["records"]:
        if row["governorate"]:
            row["governorate_source"] = "addr:state"
            continue
        matches = [
            code
            for code, geometry in regions
            if geometry.covers(Point(row["longitude"], row["latitude"]))
        ]
        if len(matches) == 1:
            row["governorate"], row["governorate_source"] = (
                matches[0],
                "geoBoundaries:EGY-ADM1-46179711",
            )
        else:
            row["governorate_source"] = ""
            missing.append(row["source_id"])
    data["enrichment"] = {
        "boundary_url": BOUNDARY_URL,
        "boundary_sha256": BOUNDARY_SHA256,
        "boundary_id": "EGY-ADM1-46179711",
        "boundary_year": "2017",
        "license": "ODbL-1.0",
        "attribution": "OpenStreetMap contributors; geoBoundaries / Wambacher",
    }
    data["report"]["with_governorate"] = sum(
        bool(r["governorate"]) for r in data["records"]
    )
    data["report"]["governorates"] = dict(
        collections.Counter(r["governorate"] or "unknown" for r in data["records"])
    )
    data["report"]["outside_or_ambiguous_boundary"] = missing
    return data


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("snapshot", type=Path)
    parser.add_argument("boundaries", type=Path)
    parser.add_argument("--output", required=True, type=Path)
    args = parser.parse_args()
    data = enrich(json.loads(args.snapshot.read_text()), args.boundaries)
    args.output.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n")
    print(json.dumps(data["report"], ensure_ascii=False, indent=2))
