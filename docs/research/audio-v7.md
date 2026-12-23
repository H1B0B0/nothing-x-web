# Speaker groups, Auracast, volume modes and Mimi intensity

These findings use [Nothing X 3.10.7 for Android](README.md). Offsets are file offsets in its ARM32 `libapp.so`. They are specific to this build. The method follows the request builder, response dispatch, payload parser and serialized Dart constants. The Kotlin path uses the command table, packet builder and conversion helper. Unit tests use synthetic frames. Physical devices, timing and firmware variants still require verification.

## CMF speakers S and M · E494 and E495

`getPartyMode` sends C045 without a payload at 0x200a58c. Both C045 and the E026 group change event use the parser at 0x33cb0b8. Byte zero selects the mode. The snapshot enum at 0x47455f stores single as 0, stereo as 1 and party as 2. A stereo record of at least nine bytes carries the channel in the low bit of byte one. The channel enum at 0x474550 maps 0 to left and 1 to right. The low seven bits of byte two contain the peer battery if the value is 1 through 100. The PWA discards the peer address and model.

The dashboard updates on E026. Changing groups clears stale peer details. The Android prompts disable dual connection in both grouped modes. Party Mode also disables EQ, Ultra Bass and button configuration. Group creation, channel swaps and leaving a group still require the speaker controls or Nothing X.

## Headphone Pro · B192

`getAuracastConnectedSource` sends C06B without a payload at 0x2f2a8f4. The response handler at 0x33c6930 checks byte zero for a connected source, then requires at least eight bytes. The browser also validates the optional name length in byte seven and discards all names and addresses. E025 schedules a new C06B read through the normal serial queue. The settings panel shows whether a source is connected. Dual connection remains unavailable while connected to a broadcast.

The browser does not request the separate C06A receiver configuration, which can include private connection data. It does not scan for broadcasts, join or leave sources, or handle protected broadcasts.

## CMF Clip Pro · B189

The bundled `supportMoreVolumeMode` rule starts at 1.0.1.84. The C078 request at 0x2016fac is associated with `getMoreVolumeMode`. At 0x2ed5114 the response dispatcher requires exactly one byte with value 0 or 1. The enum at 0x474575 maps off to 0 and on to 1. At 0x2ec485c the setter packs the same integer in a one-element list for F07E.

The control requires a valid read and another C078 after each write. Activation also requires a known standard EQ preset, inactive spatial audio, inactive long battery mode and inactive bass boost. Lower playback volume first. The live UI asks for confirmation because playback can get louder.

## Ear (2) and Ear · B155 and B171

`TWSDeviceExtKt.mimiIntensity` and `ProtocolConstant` pair C023 with F016. Both `EarTwoSppProtocol` and `EarTwosSppProtocol` pass a float to `DataExtKt.toByteArray`. `MimiManager.changeIntensity` divides the percentage by 100. The wire value is a four-byte little-endian float between 0 and 1. A four-byte reply within this range and an enabled Mimi profile are required. The browser sends the edited percentage only on confirmation and verifies the result with C023. Hearing tests, profile generation and account sync remain outside this control.

## Ear (open) · B174

The only bundled branch with `adapterVolume` has the same minimum and maximum version of 1.0.1.27. The PWA compares the last two components and requires a matching firmware report before querying the device. A version change outside that range clears the setting.

`getAdapterVolumeMode` sends C061 without a payload at 0x3ab3eac. The response dispatcher at 0x2ed3ebc constructs the same message type used in the toggle handler. The parser at 0x33cd824 treats 1 as enabled. The setter at 0x36ac534 builds one byte from the inverse of that boolean, then `switchAdapterVolumeMode` passes the payload to F063 at 0x36ac40c. The PWA accepts only an exact single-byte 0 or 1, asks for confirmation before enabling adaptive volume and checks C061 again after applying the change.

## Headphone (a) · B186 and B198

Both configurations include `transparencyModeCalibration`. Its page resides under `ear/develop/ear_transparency_calibration_page.dart`. The app checks developer mode and support in its device information flow. The configuration flag is insufficient to identify a read-only calibration status command. These entries remain missing in coverage and no calibration command is sent.

## Verification

Run `node --test tests/audioV7.test.ts tests/research.test.ts tests/device.test.ts tests/session.test.ts`. The tests cover model and firmware gates, malformed frames, privacy filtering, group notifications, mutual exclusions and round trips for each integer percentage. No audio, personal profile contents, peer addresses or source names are needed for testing.
