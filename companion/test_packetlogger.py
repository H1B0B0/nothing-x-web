import io
import struct
import unittest

from talk_packetlogger import CUES, report

START = 1760000000
TIMES = [START + t for t in CUES]


def record(t, kind, packet, order=">"):
    return struct.pack(order + "IIIB", len(packet) + 9, START + int(t), round(t % 1 * 1e6), kind) + packet


def acl(data, handle=14, cid=65):
    return struct.pack("<HHHH", 0x2000 | handle, len(data) + 4, len(data), cid) + data


def run(rows):
    return report(io.BytesIO(b"".join(rows)), TIMES)


class PacketLoggerTest(unittest.TestCase):
    def test_masked_three_cycles_and_unrelated_packets(self):
        for order in ["<", ">"]:
            def row(t, kind, packet):
                return record(t, kind, packet, order)
            rows = [
                row(0, 1, bytes([3, 11, 0, 14, 0]) + b"hidden" + bytes([1, 0])),
                row(1, 1, bytes([44, 17, 0, 15, 0]) + b"hidden" + bytes([2]) + bytes(7)),
                row(2, 3, acl(b"baseline")),
            ]
            for idx, cue in enumerate(CUES):
                rows.append(row(cue + 0.4, 3, acl(b"secret" + bytes([idx % 2]))))
                rows.append(row(cue + 0.6, 9, b"private audio"))
                rows.append(row(cue + 0.7, 2, acl(b"outbound")))
            result = run(rows + [row(18, 9, b"audio"), row(20, 0xFC, b"personal note")])
            self.assertIn("ACL entrants 7", result)
            self.assertIn("L1 (audio)", result)
            self.assertIn("appuis 3/3 · relâchements 3/3 · hors gestes 0", result)
            self.assertEqual(result.count("#1 +0.40s"), 3)
            self.assertEqual(result.count("#2 +0.40s"), 3)
            for word in ("secret", "private", "personal", "hidden", "outbound", "baseline", str(START)):
                self.assertNotIn(word, result)

    def test_no_signal_or_no_capture(self):
        self.assertIn("Aucun message court", run([record(0, 1, b""), record(7, 0x19, bytes(4)), record(20, 9, b"sound")]))
        with self.assertRaisesRegex(ValueError, "Aucun événement"):
            run([record(2, 9, b"sound")])
        with self.assertRaisesRegex(ValueError, "couvre pas"):
            run([record(0, 1, b""), record(7, 0x19, bytes(4))])

    def test_disconnect_marker_and_gap_between_sessions(self):
        for stop in (1, 9):
            rows = [record(0, 1, b""), record(stop, 0xFC, b"Disconnected from OS X Device"),
                    record(12, 0xFD, b"metadata"), record(50, 1, b"")]
            if stop == 9:
                rows.insert(1, record(4, 3, acl(b"some traffic")))
            with self.assertRaisesRegex(ValueError, "non concluant"):
                run(rows)

    def test_restart_after_first_cue_is_inconclusive(self):
        with self.assertRaisesRegex(ValueError, "non concluant"):
            run([record(0, 1, b""), record(1, 0xFC, b"Disconnected from OS X Device"),
                 record(5, 3, acl(b"some traffic")), record(18, 9, bytes(4))])

    def test_stop_after_last_release_is_valid(self):
        rows = [record(0, 1, b""), record(6, 0x19, bytes(4)), record(18, 0x19, bytes(4)),
                record(19, 0xFC, b"Disconnected from OS X Device")]
        self.assertIn("Aucun message court", run(rows))

    def test_non_target_traffic_and_control_noise(self):
        rows = [record(0, 1, b"")]
        for t in (1, 3.2, 5.3, 8.7, 9.9, 14.9, 16, 20):
            rows.append(record(t, 3, acl(b"\x1bprivate", 16, 4)))
        result = run(rows)
        self.assertIn("ATT notification", result)
        self.assertIn("appuis 3/3 · relâchements 2/3 · hors gestes 2", result)
        self.assertIn("Appareil à confirmer", result)
        self.assertNotIn("private", result)

    def test_skip_fragmented_security_and_bulk(self):
        rows = [record(0, 1, b"")]
        continuation = bytes([0, 16]) + acl(b"xx")[2:]
        for packet in (acl(b"abc", cid=6), acl(b"x" * 129), acl(b"short")[:-1], continuation):
            rows.append(record(3, 3, packet))
        self.assertIn("courts complets 0", run(rows + [record(20, 1, b"")]))

    def test_corrupt_file(self):
        for bad in [b"abc", b"x" * 100, record(0, 3, b"abc")[:-1]]:
            with self.assertRaises(ValueError):
                run([bad])
