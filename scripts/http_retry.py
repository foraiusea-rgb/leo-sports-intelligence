"""Small stdlib-only HTTP retry helpers for historical import scripts."""
from __future__ import annotations

import email.utils
import time
import urllib.error
from datetime import datetime, timezone
from typing import Callable, TypeVar

T = TypeVar("T")
RETRYABLE_STATUS = {408, 425, 429, 500, 502, 503, 504}


def retry_delay(error: urllib.error.HTTPError, attempt: int, maximum: float = 60.0) -> float:
    header = error.headers.get("Retry-After") if error.headers else None
    if header:
        try:
            return min(maximum, max(0.0, float(header)))
        except ValueError:
            try:
                when = email.utils.parsedate_to_datetime(header)
                if when.tzinfo is None:
                    when = when.replace(tzinfo=timezone.utc)
                return min(maximum, max(0.0, (when - datetime.now(timezone.utc)).total_seconds()))
            except (TypeError, ValueError, OverflowError):
                pass
    return min(maximum, 2.0 ** attempt)


def request_with_retry(operation: Callable[[], T], *, attempts: int = 5,
                       sleep: Callable[[float], None] = time.sleep) -> T:
    """Retry transient HTTP/network failures; never retry permanent 4xx responses."""
    for attempt in range(attempts):
        try:
            return operation()
        except urllib.error.HTTPError as error:
            if error.code not in RETRYABLE_STATUS or attempt == attempts - 1:
                raise
            sleep(retry_delay(error, attempt))
        except (urllib.error.URLError, TimeoutError, ConnectionError):
            if attempt == attempts - 1:
                raise
            sleep(min(60.0, 2.0 ** attempt))
    raise RuntimeError("HTTP retry loop exited unexpectedly")
