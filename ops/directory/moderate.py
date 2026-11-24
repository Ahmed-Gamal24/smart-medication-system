#!/usr/bin/env python3
"""Review or hide a reference listing without changing its account or clinical access.
Requires migration/operator database credentials via libpq environment. Dry run by default.
"""

import argparse
import json
import uuid

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("provider_id", type=uuid.UUID)
    parser.add_argument("action", choices=["publish", "hide", "suppress", "restore"])
    parser.add_argument("--reason", required=True)
    parser.add_argument("--apply", action="store_true")
    args = parser.parse_args()
    if not 5 <= len(args.reason.strip()) <= 1000:
        parser.error("Provide a specific reason (5..1000 characters)")
    import psycopg

    with psycopg.connect("") as conn, conn.transaction(), conn.cursor() as cur:
        cur.execute(
            "SELECT name,published,suppressed FROM directory_providers WHERE id=%s FOR UPDATE",
            (args.provider_id,),
        )
        row = cur.fetchone()
        if not row:
            parser.error("Reference provider not found")
        print(
            json.dumps(
                {
                    "name": row[0],
                    "published": row[1],
                    "suppressed": row[2],
                    "action": args.action,
                    "mode": "apply" if args.apply else "dry-run",
                },
                ensure_ascii=False,
            )
        )
        if args.apply:
            # Column names come only from this fixed mapping, never operator input.
            column, value = {
                "publish": ("published", True),
                "hide": ("published", False),
                "suppress": ("suppressed", True),
                "restore": ("suppressed", False),
            }[args.action]
            cur.execute(
                f"UPDATE directory_providers SET {column}=%s,suppression_reason=%s,moderated_at=now(),updated_at=now() WHERE id=%s",
                (value, args.reason.strip(), args.provider_id),
            )
