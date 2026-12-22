import io
import unittest
from contextlib import redirect_stdout
from unittest.mock import Mock, patch

import talk_direct as direct
from test_packetlogger import acl, record, run


def hfp(command, handle=14, cid=65):
    body = b"\x41\xef" + bytes([2 * len(command) + 1]) + command + b"\0"
    return acl(body, handle, cid)


def line(packet, direction="RECV"):
    handle = int.from_bytes(packet[:2], "little") & 0xFFF
    return f"1.0 headset 0x{handle:04X} {direction} {packet.hex(' ')}\n".encode()


NAME = acl(b"\x09\x01\x00\x00Nothing Ear (3)", cid=75)
NEGOTIATE = hfp(b"AT+BRSF=12\r")
ON, OFF = hfp(b"AT+BVRA=1\r"), hfp(b"AT+BVRA=0\r")


class DirectTest(unittest.TestCase):
    def simulate(self, packets):
        pressed = Mock()
        with redirect_stdout(io.StringIO()):
            total = direct.watch([line(p) for p in packets], pressed)
        self.assertEqual(total, pressed.call_count)
        return total

    def test_requires_named_ear3_and_negotiated_channel(self):
        for other in (hfp(b"AT+BVRA=1\r", 15), hfp(b"AT+BVRA=1\r", cid=66),
                      hfp(b"AT+BVRA=10\r"), hfp(b"AT+BVRA=1\rsecret"), ON[:-1], OFF):
            self.assertEqual(self.simulate([NEGOTIATE, NAME, other]), 0)
        self.assertEqual(self.simulate([NEGOTIATE, ON]), 0)
        self.assertEqual(self.simulate([NAME, ON]), 0)
        self.assertEqual(self.simulate([NEGOTIATE, NAME.replace(b"(3)", b"(2)"), ON]), 0)
        self.assertEqual(self.simulate([NAME, NEGOTIATE, ON, ON, OFF]), 1)

    def test_direction_and_handle(self):
        self.assertIsNone(direct.received(line(ON, "SEND")))
        self.assertIsNone(direct.received(line(ON).replace(b"000E", b"0010")))
        self.assertIsNone(direct.received(b"0x000e RECV FFF"))
        self.assertEqual(direct.received(line(ON)), ON)

    def test_repeated_requests(self):
        with patch("talk_direct.time.monotonic", side_effect=[10, 15, 20]):
            self.assertEqual(self.simulate([NEGOTIATE, NAME, ON, ON, ON]), 3)

    def test_release_on_interruption(self):
        calls = []
        with patch("talk_direct.time.sleep", side_effect=KeyboardInterrupt):
            with self.assertRaises(KeyboardInterrupt):
                direct.tap(lambda code, down: calls.append((code, down)), 105)
        self.assertEqual(calls, [(105, True), (105, False)])

    def test_offline_never_taps(self):
        rows = [record(0, 1, b""), record(1, 3, NEGOTIATE), record(2, 3, NAME),
                record(3.2, 3, ON), record(5.2, 3, OFF), record(18, 9, bytes(4))]
        path = Mock()
        path.open.return_value = io.BytesIO(b"".join(rows))
        with patch("talk_direct.tap") as tap:
            self.assertEqual(direct.replay(path), [(1.2, 1), (3.2, 0)])
            tap.assert_not_called()
        summary = run(rows)
        self.assertIn("AT+BVRA=1", summary)
        self.assertIn("AT+BVRA=0", summary)


class CaptureTest(unittest.TestCase):
    def test_error_categories_and_redaction(self):
        for raw, category in [
            (b"packetlogger must run as root", "ADMIN"),
            (b"Operation not permitted", "ACCES"),
            (b"Bluetooth Profile Required", "PROFIL"),
            (b"unknown option -f", "OPTIONS"),
            (b"Device busy", "OCCUPE"),
            (b"Disconnected from OS X Device", "SOURCE"),
            (b"Unexpected error", "INCONNU"),
        ]:
            with self.subTest(category=category), redirect_stdout(io.StringIO()) as output:
                details = direct.Diagnostics()
                details.errors([raw + b" private text 11:22:33:44:55:66"])
                details.explain(1)
                self.assertIn(f"[{category}]", output.getvalue())
                self.assertNotIn("private", output.getvalue())
                self.assertNotIn("11:22", output.getvalue())
                self.assertEqual(details.can_retry(1), category in ("ADMIN", "ACCES", "INCONNU"))

    def test_traffic_prevents_privilege_retry(self):
        details = direct.Diagnostics()
        with redirect_stdout(io.StringIO()):
            list(details.lines([line(NAME)]))
        self.assertFalse(details.can_retry(1))

    @patch("talk_direct.subprocess.Popen")
    @patch("talk_direct.subprocess.run")
    @patch("talk_direct.Path.is_file", return_value=True)
    def test_bad_signature_stops_capture(self, _exists, verify, start):
        verify.return_value.returncode = 1
        with self.assertRaises(SystemExit):
            direct.capture(None, admin=True)
        start.assert_not_called()

    @patch("talk_direct.subprocess.Popen")
    @patch("talk_direct.subprocess.run")
    @patch("talk_direct.Path.is_file", return_value=True)
    def test_capture_commands_and_error_streams(self, _exists, verify, start):
        verify.return_value.returncode = 0
        process = start.return_value.__enter__.return_value
        process.returncode = 1
        for admin in (False, True):
            process.stdout = io.BytesIO()
            process.stderr = io.BytesIO(b"requires root\n")
            with redirect_stdout(io.StringIO()):
                code, details = direct.capture(None, admin)
            self.assertEqual(code, 1)
            self.assertEqual(details.reasons, {"ADMIN"})
            expected = [str(direct.LOGGER), "convert", "-s", "-f", "nhdr"]
            if admin:
                expected = ["/usr/bin/sudo", "-k", "--", *expected]
            self.assertEqual(start.call_args.args[0], expected)
        self.assertEqual(verify.call_count, 2)

    @patch("talk_direct.versions")
    @patch("talk_direct.sys.platform", "darwin")
    @patch("talk_direct.os.geteuid", return_value=501)
    @patch("talk_direct.sys.stdin.isatty", return_value=True)
    @patch("talk_direct.capture")
    def test_retry_requires_explicit_consent(self, capture, _tty, _uid, _version):
        for answer in ("", "non", "o"):
            capture.reset_mock()
            capture.side_effect = [(1, direct.Diagnostics()), (0, direct.Diagnostics())]
            with redirect_stdout(io.StringIO()), patch("builtins.input", return_value=answer):
                if answer == "o":
                    direct.live(None)
                    capture.assert_called_with(None, admin=True)
                else:
                    with self.assertRaises(SystemExit):
                        direct.live(None)
                    capture.assert_called_once_with(None, False)

    @patch("talk_direct.sys.platform", "darwin")
    @patch("talk_direct.os.geteuid", return_value=0)
    @patch("talk_direct.capture")
    def test_no_privileged_python(self, capture, _uid):
        with self.assertRaises(SystemExit):
            direct.live(None, True)
        capture.assert_not_called()


class HoldTest(unittest.TestCase):
    def setUp(self):
        self.events = []
        self.output = direct.KeyOutput(
            lambda code, pressed: self.events.append((code, pressed)), 105, "F13", mode="bascule")
        self.addCleanup(self.output.release)
        self.quiet = redirect_stdout(io.StringIO())
        self.quiet.__enter__()
        self.addCleanup(self.quiet.__exit__, None, None, None)

    def test_second_request_releases_once(self):
        packets = [NAME, NEGOTIATE, ON, ON, ON]
        with patch("talk_direct.time.monotonic", side_effect=[1.0, 1.1, 4.0]):
            direct.watch(map(line, packets), self.output.press, release=self.output.release)
        self.assertEqual(self.events, [(105, True), (105, False)])
        self.assertIsNone(self.output.timer)

    def test_assistant_off_releases_immediately(self):
        direct.watch(map(line, [NEGOTIATE, NAME, ON, OFF, OFF]),
                     self.output.press, release=self.output.release)
        self.assertEqual(self.events, [(105, True), (105, False)])

    def test_expiry_and_stale_timer(self):
        self.output.press()
        first = self.output.timer
        self.assertEqual(first.interval, 10)
        self.output.press()
        self.output.press()
        first.function()
        self.assertEqual(self.events[-1], (105, True))
        self.output.timer.function()
        self.assertEqual(self.events, [(105, True), (105, False)] * 2)

    def test_timeout_without_incoming_data(self):
        self.output.limit = 0.25
        self.output.press()
        timer = self.output.timer
        self.assertEqual(self.events, [(105, True)])
        timer.join(2)
        self.assertEqual(self.events, [(105, True), (105, False)])

    @patch("talk_direct.subprocess.Popen")
    @patch("talk_direct.subprocess.run")
    @patch("talk_direct.Path.is_file", return_value=True)
    def test_stop_and_interruption_release(self, _exists, verify, start):
        verify.return_value.returncode = 0
        process = start.return_value.__enter__.return_value
        process.returncode = 0

        def interrupted():
            yield from map(line, [NAME, NEGOTIATE, ON])
            raise KeyboardInterrupt

        process.stdout = interrupted()
        process.stderr = io.BytesIO()
        with self.assertRaises(KeyboardInterrupt):
            direct.capture(self.output)
        self.assertEqual(self.events, [(105, True), (105, False)])
        process.stdout = map(line, [NAME, NEGOTIATE, ON, ON])
        process.stderr = io.BytesIO()
        direct.capture(self.output)
        self.assertEqual(self.events, [(105, True), (105, False)] * 2)
