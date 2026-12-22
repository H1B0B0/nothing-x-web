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
