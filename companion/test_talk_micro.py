import ctypes as c
import io
import unittest
from contextlib import redirect_stdout, redirect_stderr
from unittest.mock import Mock, patch

import talk_direct as direct
import talk_micro as micro


class MicroTest(unittest.TestCase):
    def setUp(self):
        self.events = []
        self.output = direct.KeyOutput(
            lambda code, pressed: self.events.append((code, pressed)), 105, "F13", "micro")
        self.addCleanup(self.output.release)

    def test_signed_peak_and_buffer_bounds(self):
        data = (c.c_int16 * 320)(1, -32768, 3)
        buffer = micro.Buffer(640, c.addressof(data), 640)
        self.assertEqual(micro.peak(buffer), 32768)
        buffer.size = 638
        with self.assertRaises(ValueError):
            micro.peak(buffer)

    def test_calibration_rejects_noise_and_silence(self):
        muted, opened, loud = [1]*60, [10]*60, [500]*60
        self.assertEqual(micro.threshold([muted, opened, muted, opened, muted]), 5)
        for windows in ([muted]*5, [loud]*5, [muted, loud, opened, loud, muted],
                        [muted, opened, muted, muted, muted], [muted]*4,
                        [muted, [0, 0, 15]*20, muted, opened, muted],
                        [muted, loud, muted, opened, []]):
            self.assertIsNone(micro.threshold(windows))

    def test_two_guided_holds(self):
        stream = [(0, 0)]
        for i, level in enumerate((0, 14, 1, 23, 0)):
            stream.extend((3*i+j/50, level) for j in range(1, 126))
        with patch("talk_micro.time.monotonic", side_effect=[0, 3, 6, 9, 12]), redirect_stdout(io.StringIO()):
            self.assertEqual(micro.calibrate(Mock(side_effect=stream)), 5)

    def simulate(self, levels, valid=lambda: True, limit=10):
        stream = [(i/50, value) for i, value in enumerate(levels)]
        read = Mock(side_effect=[*stream, KeyboardInterrupt()])
        text = io.StringIO()
        with patch("talk_micro.calibrate", return_value=5), redirect_stdout(text):
            with self.assertRaises((KeyboardInterrupt, RuntimeError)) as error:
                micro.monitor(read, valid, self.output, limit)
        return text.getvalue(), error.exception

    def test_three_seconds_held_with_brief_dropout(self):
        log, _ = self.simulate([0]*30 + [11]*70 + [0]*2 + [10]*78 + [0]*10)
        self.assertIn("3020 ms", log)
        self.assertEqual(self.events, [(105, True), (105, False)])

    def test_spikes_ignored(self):
        self.simulate([0, 90, 8, 0]*20)
        self.assertEqual(self.events, [])

    def test_limit_no_retrigger(self):
        _, error = self.simulate([20]*160, limit=1)
        self.assertIn("Limite", str(error))
        self.assertEqual(self.events, [(105, True), (105, False)])

    def test_device_change_and_cancel(self):
        _, error = self.simulate([40]*50, Mock(side_effect=[True, False]))
        self.assertIn("déconnectée", str(error))
        self.simulate([40]*20)
        self.assertEqual(self.events, [(105, True), (105, False)]*2)

    def test_refused_calibration_no_keys(self):
        with patch("talk_micro.calibrate", side_effect=RuntimeError), self.assertRaises(RuntimeError):
            micro.monitor(Mock(), Mock(), self.output, 10)
        self.assertEqual(self.events, [])

    def test_no_capture_or_privileges(self):
        with patch("talk_direct.sys.platform", "darwin"), patch("talk_direct.os.geteuid", return_value=501), \
                patch("talk_micro.run") as run, patch("talk_direct.capture") as capture:
            direct.live(None, mode="micro")
            run.assert_called_once_with(None, 10)
            capture.assert_not_called()
        for extra in (["--capture-admin"], ["--lecture", "test"], ["--limite", "31"]):
            with patch("sys.argv", ["talk", "--mode", "micro", *extra]), redirect_stderr(io.StringIO()), \
                    self.assertRaises(SystemExit) as error:
                direct.main()
            self.assertEqual(error.exception.code, 2)

    def test_no_default_device_fallback(self):
        mac = Mock()
        mac.property.side_effect = ["ear-uid", 2]
        with self.assertRaises(RuntimeError), micro.microphone(mac, 1):
            self.fail("unexpected microphone")
