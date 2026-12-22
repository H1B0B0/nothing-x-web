from contextlib import redirect_stderr
from io import StringIO
import unittest

from talk_mac import Mac, ear3, fourcc, measure


class FakeMac:
    def __init__(self, events=()):
        self.tick = 0
        self.events = dict(events)
        self.closed = False

    def input_device(self):
        return 17

    def listen(self, stack, emit):
        stack.callback(setattr, self, "closed", True)
        self.emit = emit
        return "simulation"

    def snapshot(self, dev):
        return {"entrée par défaut": 1, "muet": self.tick >= 60, "gain": None}

    def wait(self):
        self.tick += 1
        if self.tick in self.events:
            self.emit(self.events[self.tick])

    def test_run(self):
        with redirect_stderr(StringIO()):
            return measure(self, lambda: self.tick / 20)


class TalkMacTest(unittest.TestCase):
    def test_identity(self):
        self.assertTrue(ear3("Nothing Ear (3)"))
        for name in ("Ear (3a)", "Ear (2)", "Gear (3)", "USB Headset"):
            self.assertFalse(ear3(name))

    def test_only_bluetooth_inputs_and_no_ambiguous_match(self):
        mac = Mac.__new__(Mac)
        devices = [1, 2, 3]
        props = {"dev#": devices, "tran": fourcc("blue"), "stm#": [2], "lnam": "Ear (3)"}
        mac.property = lambda dev, key, *_: {(1, "tran"): fourcc("usb "), (2, "stm#"): []}.get(
            (dev, key), props[key])
        self.assertEqual(mac.input_device(), 3)
        devices.append(4)
        with self.assertRaises(SystemExit):
            mac.input_device()

    def test_two_cycles_and_unrelated_audio_change(self):
        mac = FakeMac([(60, "HID down"), (100, "HID up"), (160, "HID down"), (200, "HID up")])
        report = mac.test_run()
        self.assertIn("03.00 s · HID down", report)
        self.assertIn("10.00 s · HID up", report)
        self.assertEqual(report.count("Audio · muet"), 1)
        self.assertIn("Événements · 5", report)
        self.assertIn("gain ?", report)
        self.assertTrue(mac.closed)

    def test_silence(self):
        mac = FakeMac()
        mac.snapshot = lambda dev: {"entrée par défaut": 1}
        report = mac.test_run()
        self.assertIn("Événements · 0", report)
        self.assertEqual(mac.tick, 260)
        self.assertTrue(mac.closed)

    def test_bounded_report(self):
        mac = FakeMac([(tick, "HID press") for tick in range(1, 101)])
        self.assertEqual(mac.test_run().count(" s · "), 60)

    def test_cleanup_on_cancel(self):
        mac = FakeMac()
        def cancel():
            raise KeyboardInterrupt
        mac.wait = cancel
        with self.assertRaises(KeyboardInterrupt):
            mac.test_run()
        self.assertTrue(mac.closed)
