#!/usr/bin/env python3
"""Prepare opt-in administrator bootstrap values without printing credentials."""
import argparse
import os
from pathlib import Path
import re
import secrets


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--email", required=True, help="Owner email; use a real mailbox in production")
    parser.add_argument("--output", default=".local-build/admin-bootstrap.env")
    args = parser.parse_args()
    email = args.email.strip().lower()
    # Restrict the local-part to common characters that are literal in Compose env files.
    if not re.fullmatch(r"[a-z0-9._+-]+@[a-z0-9.-]+\.[a-z]{2,}", email):
        parser.error("Use an email with letters, digits, dots, underscores, plus or hyphen")
    root = Path(__file__).resolve().parent.parent
    target = (root / args.output).resolve()
    if not target.is_relative_to(root / ".local-build"):
        parser.error("Store credentials inside the ignored .local-build directory")
    target.parent.mkdir(parents=True, exist_ok=True)
    password = "Aa1!" + secrets.token_urlsafe(30)
    try:
        descriptor = os.open(target, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    except FileExistsError:
        parser.error("The credential file already exists; reuse it or select another filename")
    with os.fdopen(descriptor, "w") as output:
        output.write(f"BOOTSTRAP_ADMIN_EMAIL={email}\nBOOTSTRAP_ADMIN_PASSWORD={password}\n")
    print(f"Private bootstrap file created: {target}")
    print("Existing administrator passwords are never overwritten by application bootstrap.")


if __name__ == "__main__":
    main()
