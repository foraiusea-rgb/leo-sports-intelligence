import unittest
import urllib.error

from scripts.http_retry import request_with_retry


class RetryTests(unittest.TestCase):
    def test_retries_transient_http_error_then_succeeds(self):
        calls = []
        sleeps = []

        def operation():
            calls.append(1)
            if len(calls) == 1:
                raise urllib.error.HTTPError("https://example.test", 503, "busy", {}, None)
            return "ok"

        result = request_with_retry(operation, sleep=sleeps.append)
        self.assertEqual(result, "ok")
        self.assertEqual(len(calls), 2)
        self.assertEqual(sleeps, [1.0])

    def test_does_not_retry_permanent_client_error(self):
        calls = []
        sleeps = []

        def operation():
            calls.append(1)
            raise urllib.error.HTTPError("https://example.test", 401, "unauthorized", {}, None)

        with self.assertRaises(urllib.error.HTTPError):
            request_with_retry(operation, sleep=sleeps.append)
        self.assertEqual(len(calls), 1)
        self.assertEqual(sleeps, [])

    def test_stops_after_bounded_attempts(self):
        calls = []
        sleeps = []

        def operation():
            calls.append(1)
            raise TimeoutError("timed out")

        with self.assertRaises(TimeoutError):
            request_with_retry(operation, attempts=3, sleep=sleeps.append)
        self.assertEqual(len(calls), 3)
        self.assertEqual(sleeps, [1.0, 2.0])


if __name__ == "__main__":
    unittest.main()
