# Speaker processing, timers and headphone modes

The source is the [Nothing X 3.10.7 Android snapshot](README.md). Offsets refer to its ARM32 `libapp.so` file. PP references identify strings in that build's Dart object pool. This is static interoperability evidence. Tests exercise synthetic replies and a simulated serial device. Hardware and firmware variants still need validation.

## CMF Speaker S and M · E494 and E495

Both speaker entries in `ear_white_list` advertise `spatialAudio: 6`, `notUsePhoneSpatial: 1`, `exclusiveSpaceNightEq: 1`, `spatialUltraBassExclusive: 1`, `supportSoundMode: 1` and `ultraBassType: 0`.

### Virtual audio

The spatial enum at 0x4744b3 and encoder at 0x2018f14 map off and on to `[0, 0]` and `[1, 0]`. The caller at 0x3687ad4 passes the encoded list to F052 at 0x3687ccc. C04F dispatches at 0x2ed3684 to the parser at 0x33ccf08. Only those two modes are exposed for speakers. Enabling either virtual audio or night mode requires a balanced EQ, confirmed inactive bass boost and confirmation that the other mode is off. Party mode prevents enabling these effects. The app does not silently change other settings to resolve a conflict.

### Night timer

The enum at 0x4744dd maps normal and night to 0 and 1. The builder at 0x368b09c retains a duration when enabling night mode without a new value. The clamp at 0x368b114 calls 0x40bdf8c with tagged integer 0x5a0, or 720 minutes. Offsets 0x368b148, 0x368b160 and 0x368b18c pack mode and little-endian minutes for F076 at 0x368ae60. Display strings at PP 0xed63 through 0xed7b include off, half an hour and hours.

The timer can be changed while night mode is active. The UI offers no timer, 30 minutes or whole hours up to 12. C072 must supply the duration before editing. A legacy single-byte report stays read-only. The session verifies both the mode and duration after writing and refreshes a running timer on link checks. Setting night mode off clears the timer.

### Bass intensity

The mapping at 0x1d9e0d4 stores `ultraBassType` at field +0x87. These speakers have private codes 256 and 257. Neither matches the alternate scale at 0x2f68c68. The standard path from 0x355328c to 0x35535f8 doubles the level at 0x35536dc before F051 at 0x3553518. The corresponding C04E parser at 0x33c7418 divides the strength by two.

The editor offers levels 1 through 5 when bass is on. The second wire byte is 2, 4, 6, 8 or 10. A simple toggle preserves the existing nonzero strength, including an odd value. A zero or unknown strength does not trigger an assumed default. Night, virtual audio and party mode block level changes.

## Headphone standby · B175 and B186 including B198

The selector enum at 0x474500 distinguishes automatic shutdown (0) from automatic standby (1). Duration values at 0x47450f are 30, 60, 120, 180 and 240 minutes. The builder at 0x356753c preserves the selector and writes the duration as `[selector, minutes, 0]` to F00B at 0x3567478. C011 uses 0x33cbc08. PP 0xa9bf describes ANC while there is no music or call. The app labels the two modes separately and edits only the duration.

## Dirac Opteo EQ

The Flutter builder at 0x3c026b0 through 0x3c02704 uses a single byte for F01D. The Kotlin `TWSDeviceExtKt.diracOpteoEQ` route uses the two-byte little-endian default in `DataExtKt.toByteArray`. The C050 dispatcher at 0x2ed38b0 calls 0x33c7f70, which reads the first byte.

Both write formats appear in the Android app. Matching the width of an observed C050 report is an interoperability inference that still needs a device test. The browser accepts one byte or a two-byte report with a zero high byte. It keeps the prior two-byte default when no width is known and never automatically retries another write format. The standard C01F and Dirac C050 reports are isolated by model.

## CMF Clip Pro and Headphone Pro

B189 leakage modes at 0x4744eb are off (0), calls (1) and all audio (2). The prompts at PP 0xd44b, 0xedc3 and 0xf497 describe conflicts with loudness boost and spatial audio. The PWA blocks loudness boost with either leakage mode and blocks spatial processing with all-audio leakage control.

B192 Flat EQ is a physical left-earcup control. See PP 0xbdff, 0xbe47 and 0xbed7, `ProtocolConstant.EVENT_STUDIO_MODE` (E01C) and `TWSDeviceExtKt.isStudioModePayloadOn`. A changed E01C status schedules C068 and fresh reads for affected controls. The app avoids conflicting writes and does not send a simulated switch command. The device uses `useAudiodoSpatial`. Spatial settings and the coupled main and precision equalizers remain read-only on the hardware.

## Verification

Run `node --test tests/audioV8.test.ts tests/session.test.ts tests/audioV7.test.ts tests/research.test.ts tests/device.test.ts tests/cmfExtras.test.ts`. These tests check valid and malformed frames, mode conflicts, preserved selectors, stale timer replies and the physical switch refresh.

The Chromium test in `tests/audioV8.spec.ts` checks the speaker controls together at a 320 px viewport in demo mode.
