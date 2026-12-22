#!/usr/bin/env python3
"""Page through one StatsBomb Open Data competition/season using Leo's protected API."""
from __future__ import annotations

import argparse
import json
import os
import sys
import time
import urllib.error
import urllib.request

from http_retry import request_with_retry


def post_json(url: str, token: str, body: dict) -> dict:
    def operation() -> dict:
        request = urllib.request.Request(
            url,
            data=json.dumps(body).encode("utf-8"),
            headers={"Authorization": "Bearer " + token, "Content-Type": "application/json"},
            method="POST",
        )
        with urllib.request.urlopen(request, timeout=180) as response:
            result = json.loads(response.read().decode("utf-8"))
            if not isinstance(result, dict) or result.get("ok") is not True:
                raise ValueError("Worker returned an unexpected success response")
            return result
    return request_with_retry(operation)


def main() -> int:
    parser = argparse.ArgumentParser(description="Import a StatsBomb Open Data season in bounded pages.")
    parser.add_argument("--base-url", required=True, help="Your deployed Leo Worker URL; HTTPS required.")
    parser.add_argument("--competition-id", type=int, required=True)
    parser.add_argument("--season-id", type=int, required=True)
    parser.add_argument("--page-size", type=int, default=10, choices=range(1, 26))
    parser.add_argument("--start-offset", type=int, default=0)
    parser.add_argument("--max-matches", type=int, default=0, help="0 means all available matches.")
    parser.add_argument("--delay", type=float, default=1.0)
    args = parser.parse_args()
    token = os.environ.get("LEO_INGESTION_TOKEN")
    if not token:
        print("Set LEO_INGESTION_TOKEN in your environment.", file=sys.stderr)
        return 2
    if not args.base_url.startswith("https://"):
        parser.error("--base-url must use HTTPS")
    if args.start_offset < 0 or args.max_matches < 0 or args.delay < 0:
        parser.error("offset, max-matches and delay cannot be negative")

    base = args.base_url.rstrip("/") + "/api/admin/ingest/statsbomb"
    offset = args.start_offset
    total_imported = total_skipped = total_seen = 0
    while True:
        page_size = args.page_size
        if args.max_matches:
            remaining = args.max_matches - total_seen
            if remaining <= 0:
                break
            page_size = min(page_size, remaining)
        try:
            result = post_json(base, token, {
                "competition_id": args.competition_id,
                "season_id": args.season_id,
                "limit": page_size,
                "offset": offset,
            })
        except urllib.error.HTTPError as error:
            print(f"Import failed: HTTP {error.code}: {error.read().decode('utf-8', errors='replace')[:1000]}", file=sys.stderr)
            return 1
        except (urllib.error.URLError, TimeoutError, json.JSONDecodeError, ValueError) as error:
            print(f"Import failed: {error}", file=sys.stderr)
            return 1

        seen = int(result.get("seen", 0))
        total_seen += seen
        total_imported += int(result.get("imported", 0))
        total_skipped += int(result.get("skipped", 0))
        print(json.dumps(result, indent=2))
        offset += seen
        available = int(result.get("available_matches", 0))
        if seen == 0 or offset >= available:
            break
        if args.delay:
            time.sleep(args.delay)

    print(f"Finished. Seen: {total_seen}; imported: {total_imported}; skipped: {total_skipped}.")
    return 0 if total_skipped == 0 else 1


if __name__ == "__main__":
    raise SystemExit(main())
