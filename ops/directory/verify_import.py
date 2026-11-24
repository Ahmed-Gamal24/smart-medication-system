#!/usr/bin/env python3
"""Exercise actual transactional imports against the disposable integration database only."""

import datetime as dt
import os
import uuid
import psycopg
from catalog import normalize
from import_catalog import apply


def main():
    # Never accepts live credentials or a remote server. This port belongs to compose.test.yaml.
    with psycopg.connect(
        host="127.0.0.1",
        port=15436,
        dbname="smart_medication_test",
        user="postgres",
        password=os.environ.get("TEST_DB_PASSWORD", "smart-medication-test-password"),
        autocommit=True,
    ) as conn:
        source_id = "node/" + str(uuid.uuid4().int % 10**15 + 1)
        record, _ = normalize(
            {
                "name": "Import verification practice",
                "healthcare:speciality": "cardiology",
            },
            source_id,
            30,
            31,
            "2026-01-01T00:00:00+00:00",
        )
        data = {
            "format": 1,
            "source": "osm",
            "dataset_url": "https://download.geofabrik.de/africa/egypt-latest.osm.pbf",
            "dataset_sha256": "a" * 64,
            "license": "ODbL-1.0",
            "records": [record],
        }
        batches = []
        claimed_account = uuid.uuid4()
        try:
            before = conn.execute("SELECT count(*) FROM users").fetchone()[0]
            batches.append(apply(conn, data, publish=True))
            batches.append(apply(conn, data, publish=True))
            assert (
                conn.execute(
                    "SELECT count(*) FROM directory_locations WHERE source_id=%s",
                    (source_id,),
                ).fetchone()[0]
                == 1
            )
            conn.execute(
                "UPDATE directory_providers SET suppressed=true,published=false WHERE id=%s",
                (record["id"],),
            )
            record["name"] = "Updated source name"
            record["source_updated_at"] = "2026-02-01T00:00:00+00:00"
            batches.append(apply(conn, data, publish=True))
            assert conn.execute(
                "SELECT name,suppressed,published FROM directory_providers WHERE id=%s",
                (record["id"],),
            ).fetchone() == ("Updated source name", True, False)
            conn.execute(
                "insert into users(id,full_name,email,password_hash,role) values(%s,'Claim lifecycle verification',%s,'test','doctor')",
                (claimed_account, str(claimed_account) + "@example.invalid"),
            )
            conn.execute(
                "update directory_providers set linked_doctor_user_id=%s,claimed_at=now(),suppressed=false,published=true where id=%s",
                (claimed_account, record["id"]),
            )
            conn.execute("delete from users where id=%s", (claimed_account,))
            batches.append(apply(conn, data, publish=True))
            assert conn.execute(
                "select linked_doctor_user_id is null and claimed_at is not null from directory_providers where id=%s",
                (record["id"],),
            ).fetchone()[0]
            assert (
                conn.execute(
                    "select count(*) from public_directory_providers where id=%s",
                    (record["id"],),
                ).fetchone()[0]
                == 0
            )
            record["source_updated_at"] = "2025-01-01T00:00:00+00:00"
            record["name"] = "Stale source name"
            count = conn.execute("SELECT count(*) FROM directory_imports").fetchone()[0]
            try:
                apply(conn, data, publish=True)
            except ValueError:
                pass
            else:
                raise AssertionError("Stale revision accepted")
            assert (
                conn.execute("SELECT count(*) FROM directory_imports").fetchone()[0]
                == count
            )
            assert (
                conn.execute(
                    "SELECT name FROM directory_providers WHERE id=%s", (record["id"],)
                ).fetchone()[0]
                == "Updated source name"
            )
            assert conn.execute("SELECT count(*) FROM users").fetchone()[0] == before
            print(
                "PASS: real imports are idempotent, preserve moderation/erased claims, reject stale revisions atomically and create no accounts"
            )
        finally:
            conn.execute("DELETE FROM users WHERE id=%s", (claimed_account,))
            conn.execute(
                "DELETE FROM directory_locations WHERE source_id=%s", (source_id,)
            )
            conn.execute("DELETE FROM directory_providers WHERE id=%s", (record["id"],))
            for batch in batches:
                conn.execute("DELETE FROM directory_imports WHERE id=%s", (batch,))


if __name__ == "__main__":
    main()
