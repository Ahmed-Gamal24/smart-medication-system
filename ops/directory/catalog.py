"""Pure normalization rules for public reference data, independent of account/clinical models."""

import json
import math
import re
import uuid
from pathlib import Path

NAMESPACE = uuid.UUID("53f39d87-3d08-4dfa-a238-2cc0dadfdf15")
CATALOG = json.loads(
    (
        Path(__file__).resolve().parents[2]
        / "src/main/resources/reference-data/egypt-care.json"
    ).read_text()
)
# Explicit source tags only: names are never used to guess professional credentials.
SPECIALTIES = {
    "general": "general-practice",
    "general_practice": "general-practice",
    "family_medicine": "family-medicine",
    "internal": "internal-medicine",
    "internal_medicine": "internal-medicine",
    "cardiology": "cardiology",
    "paediatrics": "pediatrics",
    "pediatrics": "pediatrics",
    "gynaecology": "obstetrics-gynecology",
    "gynecology": "obstetrics-gynecology",
    "dermatology": "dermatology",
    "neurology": "neurology",
    "psychiatry": "psychiatry",
    "ophthalmology": "ophthalmology",
    "otolaryngology": "ent",
    "orthopaedics": "orthopedics",
    "orthopedics": "orthopedics",
    "urology": "urology",
    "dentistry": "dentistry",
    "dentist": "dentistry",
    "dental": "dentistry",
    "dental_oral_maxillo_facial_surgery": "dentistry",
    "nephrology": "nephrology",
    "gastroenterology": "gastroenterology",
    "hepatology": "hepatology",
    "pulmonology": "pulmonology",
    "oncology": "oncology",
    "haematology": "hematology",
    "endocrinology": "endocrinology",
    "rheumatology": "rheumatology",
    "radiology": "radiology",
    "diagnostic_radiology": "radiology",
    "surgery": "general-surgery",
    "paediatric_surgery": "pediatric-surgery",
    "plastic_surgery": "plastic-surgery",
}
VALID_SPECIALTIES = {o["code"] for o in CATALOG["specialties"]}
SPECIALTIES = {k: v for k, v in SPECIALTIES.items() if v in VALID_SPECIALTIES}


def stable_id(source_id):
    return str(uuid.uuid5(NAMESPACE, "osm:" + source_id))


def text(value, maximum):
    return " ".join(str(value or "").split())[:maximum]


def normalize(tags, source_id, latitude, longitude, updated_at=None):
    """Return a candidate, or a rejection reason. No inferred address, hours or identity."""
    if not all(
        isinstance(v, (int, float)) and math.isfinite(v) for v in (latitude, longitude)
    ):
        return None, "missing_coordinates"
    if not (22 <= latitude <= 32 and 24 <= longitude <= 37):
        return None, "outside_egypt_bounds"
    if tags.get("addr:country", "EG").upper() not in ("EG", "EGYPT", "مصر"):
        return None, "other_country"
    if (
        any(tags.get(k) == "yes" for k in ("disused", "abandoned", "demolished"))
        or tags.get("access") == "private"
    ):
        return None, "inactive_or_private"
    if (
        "veterinary" in tags.get("healthcare:speciality", "").lower()
        or tags.get("healthcare") == "veterinary"
    ):
        return None, "veterinary_care"
    name = text(tags.get("name:ar") or tags.get("name"), 255)
    if not name:
        return None, "missing_name"
    # A single unambiguous known specialty; do not map a multi-specialty clinic to one doctor.
    raw_specialty = tags.get("healthcare:speciality", "")
    specialty = SPECIALTIES.get(raw_specialty, "")
    if not raw_specialty and (
        tags.get("amenity") == "dentist" or tags.get("healthcare") == "dentist"
    ):
        specialty = "dentistry"
    state = text(tags.get("addr:state"), 120).casefold()
    governorate = next(
        (
            o["code"]
            for o in CATALOG["governorates"]
            if state
            and state
            in {str(v).casefold() for v in [o["code"], o["ar"], o["en"], *o["aliases"]]}
        ),
        None,
    )
    raw_phone = text(tags.get("contact:phone") or tags.get("phone"), 200)
    phone = raw_phone if re.fullmatch(r"[+0-9() .-]{5,40}", raw_phone) else ""
    address = text(
        ", ".join(
            filter(None, [tags.get("addr:housenumber"), tags.get("addr:street")])
        ),
        500,
    )
    return {
        "id": stable_id(source_id),
        "source_id": source_id,
        "source_url": "https://www.openstreetmap.org/" + source_id,
        "source_updated_at": updated_at,
        "name": name,
        "specialty": specialty,
        "governorate": governorate,
        "governorate_source": "addr:state" if governorate else "",
        "area": text(tags.get("addr:suburb") or tags.get("addr:city"), 120),
        "address": address,
        "phone": phone,
        "latitude": latitude,
        "longitude": longitude,
        "raw_hours": text(tags.get("opening_hours"), 1000),
        "raw_specialty": text(raw_specialty, 1000),
    }, None


def deduplicate(records):
    """Flag probable point/building duplicates for review; never merge people by name alone."""
    accepted, duplicates = [], []
    for record in sorted(records, key=lambda r: r["source_id"]):
        duplicate = next(
            (
                old
                for old in accepted
                if old["name"].casefold() == record["name"].casefold()
                and old["specialty"] == record["specialty"]
                and abs(old["latitude"] - record["latitude"]) < 0.0002
                and abs(old["longitude"] - record["longitude"]) < 0.0002
            ),
            None,
        )
        if duplicate:
            duplicates.append(
                {
                    "source_id": record["source_id"],
                    "possible_duplicate_of": duplicate["source_id"],
                }
            )
        else:
            accepted.append(record)
    return accepted, duplicates
