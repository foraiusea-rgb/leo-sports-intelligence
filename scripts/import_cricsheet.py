#!/usr/bin/env python3
"""Stream a Cricsheet ZIP locally and submit individual JSON matches to Leo."""
from __future__ import annotations

import argparse
import json
import os
import sys
import tempfile
import time
import urllib.error
import urllib.request
import zipfile
from pathlib import Path

from http_retry import request_with_retry

ARCHIVES = {
    "all": "https://cricsheet.org/downloads/all_json.zip",
    "tests": "https://cricsheet.org/downloads/tests_json.zip",
    "odis": "https://cricsheet.org/downloads/odis_json.zip",
    "t20s": "https://cricsheet.org/downloads/t20s_json.zip",
}
MAX_MATCH_BYTES = 5_000_000


def download(url: str, destination: Path) -> None:
    def operation() -> None:
        request = urllib.request.Request(url, headers={"User-Agent": "Leo-Sports-Intelligence/phase-5"})
        with urllib.request.urlopen(request, timeout=90) as response, destination.open("wb") as out:
            while chunk := response.read(1024 * 1024):
                out.write(chunk)
    request_with_retry(operation)


def post_match(base_url: str, token: str, filename: str, payload: bytes) -> dict:
    def operation() -> dict:
        request = urllib.request.Request(
            base_url.rstrip("/") + "/api/admin/ingest/cricsheet-match",
            data=payload,
            headers={
                "Authorization": "Bearer " + token,
                "Content-Type": "application/json",
                "X-Cricsheet-Filename": Path(filename).name,
                "User-Agent": "Leo-Sports-Intelligence/phase-5",
            },
            method="POST",
        )
        with urllib.request.urlopen(request, timeout=90) as response:
            result = json.loads(response.read().decode("utf-8"))
            if not isinstance(result, dict) or result.get("ok") is not True:
                raise ValueError("Worker returned an unexpected success response")
            return result
    return request_with_retry(operation)


def main() -> int:
    parser = argparse.ArgumentParser(description="Import Cricsheet JSON matches into Leo Sports Intelligence.")
    parser.add_argument("--base-url", required=True, help="Your deployed Leo Worker URL, e.g. https://your-worker.example.workers.dev")
    parser.add_argument("--format", choices=ARCHIVES, default="all")
    parser.add_argument("--limit", type=int, default=0, help="Maximum matches to submit; 0 means all.")
    parser.add_argument("--delay", type=float, default=0.5, help="Seconds between successful submissions.")
    parser.add_argument("--keep-zip", action="store_true", help="Keep the downloaded ZIP in the current directory.")
    args = parser.parse_args()

    token = os.environ.get("LEO_INGESTION_TOKEN")
    if not token:
        print("Set LEO_INGESTION_TOKEN in your environment; never paste it into chat or commit it.", file=sys.stderr)
        return 2
    if args.limit < 0 or args.delay < 0:
        parser.error("--limit and --delay cannot be negative")
    if not args.base_url.startswith("https://"):
        parser.error("--base-url must use HTTPS")

    archive_url = ARCHIVES[args.format]
    if args.keep_zip:
        zip_path = Path(f"cricsheet-{args.format}.zip")
        download(archive_url, zip_path)
        temporary = None
    else:
        temporary = tempfile.TemporaryDirectory(prefix="leo-cricsheet-")
        zip_path = Path(temporary.name) / "archive.zip"
        download(archive_url, zip_path)

    submitted = imported = skipped = failed = 0
    try:
        with zipfile.ZipFile(zip_path) as archive:
            entries = [item for item in archive.infolist() if item.filename.lower().endswith(".json") and not item.is_dir()]
            print(f"Archive contains {len(entries)} JSON files.")
            for entry in entries:
                if args.limit and submitted >= args.limit:
                    break
                if entry.file_size > MAX_MATCH_BYTES:
                    skipped += 1
                    print(f"SKIP {entry.filename}: exceeds 5 MB endpoint limit")
                    continue
                payload = archive.read(entry)
                try:
                    result = post_match(args.base_url, token, entry.filename, payload)
                    submitted += 1
                    imported += 1
                    print(f"OK {submitted}: {entry.filename} — {result.get('deliveries', 0)} deliveries; fixture {result.get('fixture_id')}")
                except urllib.error.HTTPError as error:
                    detail = error.read().decode("utf-8", errors="replace")[:500]
                    if error.code == 401:
                        print("Authentication failed. Check the Cloudflare INGESTION_TOKEN secret.", file=sys.stderr)
                        return 3
                    failed += 1
                    print(f"FAIL {entry.filename}: HTTP {error.code}: {detail}", file=sys.stderr)
                except (urllib.error.URLError, TimeoutError, json.JSONDecodeError, ValueError) as error:
                    failed += 1
                    print(f"FAIL {entry.filename}: {error}", file=sys.stderr)
                if args.delay:
                    time.sleep(args.delay)
    finally:
        if temporary:
            temporary.cleanup()

    print(f"Finished. Successful submissions: {imported}; failed: {failed}; skipped: {skipped}.")
    print("Re-running is safe: the source filename is used as the stable Cricsheet match key.")
    return 1 if failed else 0


if __name__ == "__main__":
    raise SystemExit(main())
