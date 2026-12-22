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
        for i, level in enumerate((0, 1, 14, 600, 1, 0, 23, 410, 0, 0)):
            stream.extend((3*i+j/50, level) for j in range(1, 126))
        text = io.StringIO()
        with patch("talk_micro.time.monotonic", side_effect=range(0, 30, 3)), redirect_stdout(text):
            self.assertEqual(micro.calibrate(Mock(side_effect=stream)), 5)
        self.assertIn("maintenu 2/2 · relâché 0/3", text.getvalue())

    def test_released_speech_stops_before_requesting_a_hold(self):
        # Synthetic blocks matching the first reported 90th percentiles.
        rest = [0]*18 + [15]*41 + [23]
        voice = [0]*6 + [11898]*93 + [17054]
        text = io.StringIO()
        with patch("talk_micro.sample", side_effect=[rest, voice]) as sample, redirect_stdout(text):
            with self.assertRaisesRegex(RuntimeError, "bouton relâché"):
                micro.monitor(Mock(), lambda: True, self.output, 10)
        self.assertEqual(self.events, [])
        self.assertEqual(sample.call_count, 2)
        self.assertNotIn("MAINTENEZ", text.getvalue())
        self.assertIn("P90 11898", text.getvalue())

    def test_first_trial_requires_enough_blocks_and_ignores_isolated_peaks(self):
        with self.assertRaisesRegex(RuntimeError, "incomplètes"):
            micro.check_released([], [0]*100)
        micro.check_released([0]*60, [0]*98 + [2000]*2)

    def test_min_max_is_not_enough(self):
        # Both sets have the same extrema as the reported test. Neither proves
        # that a zero sample denotes an intentional press.
        for n in (1, 58):
            quiet = [[0]*(60-n) + [level]*n for level in (37, 0, 27, 0, 22)]
            self.assertIsNone(micro.threshold(quiet))
            with redirect_stdout(io.StringIO()), self.assertRaisesRegex(RuntimeError, "suivre le doigt"):
                micro.evaluate(quiet, [[level]*60 for level in (0, 700, 0, 800, 0)])

    def test_speech_only_does_not_arm_physical_hold(self):
        # Simulated digital mute while released, but also while held in silence.
        quiet = [[0]*60 for _ in range(5)]
        quiet[1][49] = 2
        speech = [[0]*100 for _ in range(5)]
        speech[1][61:91] = [3600]*30
        speech[3][34:87] = [7200]*53
        windows = [window for pair in zip(quiet, speech) for window in pair]
        log = io.StringIO()
        with patch("talk_micro.sample", side_effect=windows), redirect_stdout(log):
            with self.assertRaisesRegex(RuntimeError, "suivre le doigt"):
                micro.monitor(Mock(), lambda: True, self.output, 10)
        self.assertIn("maintenu 2/2 · relâché 0/3", log.getvalue())
        self.assertEqual(self.events, [])

    def test_ignore_only_isolated_spikes(self):
        held = [12]*60
        for n, result in ((1, 5), (2, 5), (3, None)):
            released = [0]*(60-n) + [37]*n
            self.assertEqual(micro.threshold([released, held, released, held, released]), result)

    def test_wrong_direction_and_no_contrast(self):
        quiet = [[v]*60 for v in (0, 12, 0, 14, 0)]
        for volumes, message in (
            ((300, 0, 450, 0, 430), "inversion"),
            ((200, 300, 300, 300, 500), "coupure"),
            ((0, 0, 0, 0, 0), "non confirmée"),
            ((0, 400, 0, 0, 0), "non confirmée"),
        ):
            with redirect_stdout(io.StringIO()), self.assertRaisesRegex(RuntimeError, message):
                micro.evaluate(quiet, [[v]*60 for v in volumes])
        silence = [[0]*60]*5
        with redirect_stdout(io.StringIO()), self.assertRaisesRegex(RuntimeError, "entièrement nul"):
            micro.evaluate(silence, silence)
        with self.assertRaisesRegex(RuntimeError, "incomplètes"):
            micro.evaluate(silence, silence[:3])

    def test_drop_during_speech_or_false_press(self):
        quiet = [[v]*60 for v in (0, 12, 0, 14, 0)]
        for index, value in ((1, 0), (2, 20)):
            speech = [[v]*60 for v in (0, 500, 0, 400, 0)]
            speech[index][30:34] = [value]*4
            with redirect_stdout(io.StringIO()), self.assertRaisesRegex(RuntimeError, "instable"):
                micro.evaluate(quiet, speech)

    def test_report_and_percentile(self):
        self.assertEqual(micro.describe([0]*30 + [22]*30),
                         "0–22 · P90 22 · zéro 50% · suite 600 ms")
        self.assertEqual(micro.percentile([0]*57 + [70]*3, 95), 0)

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
