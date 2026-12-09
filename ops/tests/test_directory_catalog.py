import copy
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "directory"))
from catalog import normalize, deduplicate
from import_catalog import validate


class DirectoryCatalogTest(unittest.TestCase):
    def record(self, **tags):
        return normalize(
            {"amenity": "doctors", "name": "عيادة تجريبية", **tags}, "node/123", 30, 31
        )[0]

    def snapshot(self, row=None):
        return {
            "format": 1,
            "source": "osm",
            "dataset_url": "https://download.geofabrik.de/africa/egypt-latest.osm.pbf",
            "dataset_sha256": "a" * 64,
            "license": "ODbL-1.0",
            "records": [row or self.record()],
        }

    def test_missing_specialty_contact_and_hours_are_never_invented(self):
        row = self.record(
            **{"phone": "javascript:alert(1)", "name": "Dr Heart expert cardiologist"}
        )
        self.assertEqual(
            (row["specialty"], row["phone"], row["raw_hours"], row["governorate"]),
            ("", "", "", None),
        )
        self.assertEqual(
            self.record(**{"healthcare:speciality": "cardiology"})["specialty"],
            "cardiology",
        )
        self.assertEqual(
            self.record(**{"healthcare:speciality": "internal;cardiology"})[
                "specialty"
            ],
            "",
        )

    def test_rejects_veterinary_inactive_and_out_of_region_records(self):
        for tags in [
            {"healthcare:speciality": "veterinary_medicine"},
            {"disused": "yes"},
            {"access": "private"},
        ]:
            self.assertIsNone(self.record(**tags))
        self.assertIsNone(normalize({"name": "Test"}, "node/1", 40, 31)[0])

    def test_point_building_duplicates_are_held_but_distant_branches_remain(self):
        a = self.record()
        b = {**a, "source_id": "way/23", "latitude": 30.00001}
        c = {**a, "source_id": "node/456", "latitude": 31}
        accepted, held = deduplicate([a, b, c])
        self.assertEqual(len(accepted), 2)
        self.assertEqual(len(held), 1)
        self.assertEqual(held[0]["source_id"], "way/23")

    def test_import_rejects_tampered_id_source_url_phone_and_duplicate_records(self):
        row = self.record()
        validate(self.snapshot(row))
        for changes in [
            {"id": "00000000-0000-0000-0000-000000000001"},
            {"source_url": "https://evil.example"},
            {"phone": "tel:12345"},
            {"specialty": "invented"},
            {"governorate": "invented"},
            {"latitude": float("nan")},
        ]:
            with self.assertRaises(ValueError):
                validate(self.snapshot({**row, **changes}))
        duplicate = self.snapshot()
        duplicate["records"] *= 2
        with self.assertRaises(ValueError):
            validate(duplicate)
        private = self.snapshot()
        private["records"][0]["patient_id"] = "secret"
        with self.assertRaises(ValueError):
            validate(private)


if __name__ == "__main__":
    unittest.main()
