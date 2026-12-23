# Nothing X Android interoperability notes

[Device and feature matrix](coverage.md) · [Command index](commands.md) · [Extraction scripts](../../scripts/research) · [Web protocol](../../src/device/protocol.ts)

This analysis covers the bundled Android **3.10.7** configuration for [com.nothing.smartcenter](https://play.google.com/store/apps/details?id=com.nothing.smartcenter). It combines the global and China product tables. A profile can be present in the app before a product is released. Runtime settings, regional services and later releases can change what a user sees.

[Audio modes](audio-v7.md) · [Gesture defaults](gestures-v7.md) · [CMF personal settings](planner-v7.md) · [CMF health records](history-v7.md)

[Audio controls](audio-v8.md) · [EQ editing](eq-v8.md) · [Watch shortcuts and alerts](watch-v8.md) · [Measurement settings and trends](history-v8.md)

## How to read the evidence

| Evidence | What it establishes | What still needs verification |
| --- | --- | --- |
| Catalogue and capability tables | Known product IDs, revision limits, per-model options, gesture templates and profile variants | Which rule wins on each device and which features a remote configuration enables |
| DEX code and Android command builders | Command numbers, field order, byte widths, Android APIs and response types in specific code paths | Which of those paths the current Flutter UI uses |
| Strings in the ARMv7 Flutter library | References to screens, Bluetooth modules and possible method names | Dart control flow, payloads, and whether a method runs |
| [Ear (web)](https://github.com/radiance-project/ear-web/blob/108c85457722f10475873f84425964cc0414bd1f/res/js/bluetooth_socket.js) | Independent protocol implementation and model-specific choices | Behaviour on untested revisions |
| Web tests | State transitions and packet layouts for supplied fixtures | Physical behaviour, timing and transport compatibility on each device |

### Offline compatibility checks

Run `npm run test:compat` with Node 24. This compares the published matrix with the current model profiles, then exercises the web session against simulated replies. The [compact fixture](../../tests/fixtures/nothing-x-3.10.7.json) contains product IDs, version ranges, capability values, screen geometry and numeric gesture mappings. It runs without a phone, connected device, Android binaries or network access. The desktop workflow runs it on macOS and Windows.

To reproduce the fixture from a separate analysis, run `node scripts/research/fixture.mjs "$work/inventory.json" "$work/fixture.json"` and compare the result against the checked-in file. A new Android release may need new input fields or different rules. Review those changes separately. To update the matrix after an implementation change, run `node scripts/research/coverage.mjs tests/fixtures/nothing-x-3.10.7.json` and review the diff.

### Build and reproducibility

The base and split package set came from an APKPure mirror. Android apksigner verified the same signing certificate on all 20 APKs in the set. This checks consistency within the set. There was no separate Play Store installation for comparison.

- Base APK SHA-256 `93d62a6a3764e779933947542f590db2a0ae100d265bb2fd85f74b5129260f82`
- Signing certificate SHA-256 `38183efa71088bc59befeff4a691a26b723a384966ee1231c5ca234185cc3487`
- ARMv7 libapp.so SHA-256 `ec5efb38b5d1a406151da978793b07eab5cb8c26e5999ce8488145765030deea`

JADX 1.5.7 processed all nine DEX files. Its default pass reported 337 errors across all packages. Of 3,694 Java files in the Nothing namespace, 234 contained at least one method stub. Simple mode reported 130 errors across the app and left stubs in three Nothing files. The fallback pass emitted lower-level instructions for those files. That output does not recover the original Kotlin or Dart source. The ARMv7 split also contains native libraries. The [ARMv7 analysis](../../scripts/research/arm.py) indexes selected instruction sequences alongside the Flutter strings. It is specific to the pinned image and runs on a little-endian host.

Use a separate working directory for the Android inputs and outputs. Python 3.11+ and Node 24+ run the analysis offline. The APK and library hashes are pinned. The scripts do not install the application or contact its servers.

```sh
work=/path/to/local-analysis
jadx --no-imports --comments-level error -d "$work/decoded" "$work/base.apk"
jadx --no-imports --decompilation-mode simple -r -d "$work/simple" "$work/base.apk"
jadx --no-imports --decompilation-mode fallback -r -d "$work/lowlevel" "$work/base.apk"
python3 scripts/research/inventory.py "$work/base.apk" --catalogue "$work/catalogue.json" > "$work/inventory.json"
python3 scripts/research/native.py "$work/decoded/sources" "$work/config.armeabi_v7a.apk" > "$work/native.json"
node scripts/research/coverage.mjs "$work/inventory.json" "$work/coverage.json"
node scripts/research/commands.mjs "$work/native.json"
node scripts/research/replay.mjs "$work/inventory.json" "$work/replay.json"
```

JADX may return a non-zero status when some methods cannot be reconstructed. Inspect those diagnostics before using its output. The inventory stores version limits alongside each rule. A zero or absent field is distinct from a positive capability. The summary counts only positive fields from a curated list. The operations array preserves menu groups, platform gates, gesture names and operation IDs, including fixed entries. A negative operation number can identify a submenu. Never send these menu numbers as wire commands.

The optional catalogue output uses a new file. It covers the 95 international and 76 China catalogue entries, platform flags for control and tutorial illustrations, guide availability, and 38 Magic Button media integrations. A listing is evidence of a declared integration only. Membership and platform restrictions can still apply.

## Audio and cases

The main sources are `base/protocol/constant/ProtocolConstant`, `core/ext/TWSDeviceExtKt`, `base/util/ext/DataExtKt`, `core/entity`, and `base/protocol/entity` under `com.nothing`. The native index associates symbolic constants with individual builder methods. Some builders share commands. The web implementation uses [typed settings](../../src/device/settings.ts), [per-model choices](../../src/device/audioOptions.ts) and [EQ codecs](../../src/device/bands.ts).

| Function | Query | Change or event | Interpretation |
| --- | --- | --- | --- |
| Battery | C007 | E001 | Count followed by component and status pairs |
| Product, finish, features | C01C, C00C, C00D | — | Decode the reported identifier and feature mask in little-endian order. A colour is model-specific. |
| Gestures | C018 | F003 | Four bytes per record identify the device, button, gesture and action. Preserve separate case, crown and slider slots. |
| Noise control | C01E | F00F, E003 | Current mode and ANC strength can arrive separately |
| Fit test | — | F014, E00D | Start once by user request. The event carries left then right results. Acknowledgement does not complete the test. |
| EQ preset and Dirac | C01F, C050 | F010, F01D | Different preset tables and command pairs |
| Simple EQ | C044 | F041 | Three filters. Keep the frequencies and Q factors returned by the hardware. |
| Advanced EQ mode and values | C04C, C04D | F04F, F050 | The web editor handles an eight-band layout only |
| Additional driver mode and values | C06C, C06D | F06C, F06D | On B192 the main and precision curves are displayed independently in read-only mode. |
| Bass boost | C04E | F051 | Enable field and model-dependent level |
| Spatial audio | C04F | F052 | Mode and optional head-tracking flag. Available choices vary by product. |
| Codec preference | C029 | F01C | The source OS negotiates the actual codec. Android has a boolean LHDC path and Ear (web) uses a codec index. |
| Wear detection, latency, dual connection | C00E, C041, C027 | F004, F040, F01A | Some dual connection rules declare a reboot |
| Personal ANC and Mimi | C020, C022 | F011, F015 | Existing profiles only. Calibration also involves native or vendor components. |
| Studio and leakage | C068, C071 | E01C, F075 | Studio state is read-only in the PWA. Leakage uses a scenario byte. |
| Speaker sound mode | C072 | F076 | SoundModeEntity uses one mode byte plus little-endian minutes. Mode 1 identifies night mode. E494 and E495 can send the three-byte mode after a complete response. Activation preserves the reported timer. TWSDeviceExtKt.setSoundModeNormal sends three zero bytes to cancel it. A one-byte status remains read-only. |

SimpleEQEntity serializes five header bytes followed by 13 bytes per filter. EQEntity prepends the profile index. Each filter has a type byte, gain, frequency and Q as three little-endian float32 values. For three and eight filters this gives 44 and 110 bytes respectively. Some implementations pad the simple form. The decoder accepts nine extra zero bytes, while the encoder uses the compact Android form.

**Ear (3).** The web Super Mic and walkie-talkie switches use C05E/F05F and C060/F061 from Ear (web). Call transparency and voice processing use C05F/F060 and C064/F065. These are separate from a physical button-down event. Android's generated SuperMicDevice carries two enable flags. NtSupperMicApi listens for Android audio-device changes and WalkTalkTitleService updates a Quick Settings tile. None of those fields provides a reliable button-release signal. Audio silence can occur while TALK is held.

**Other transports.** NtCaseBleHostApi has a distinct case connection and message channel. NtStereoPeerHostApi exposes a separate speaker peer scan and connection. The app also contains Flutter references to recording transfers, Auracast, diagnostics and party mode. A serial connection to one audio device does not establish access to those other transports.

### Model-specific updates

- [Read-only case versions and audio events](audio-events.md) cover the optional Ear (3) case read, LED, ANC, game mode and Audiodo notifications.
- [Find the browser from the watch](watch-finder.md) handles an explicitly enabled foreground alert on D395, D398 and D399.
- [Community protocol checks](watch-interop.md) cover local files, workouts, sleep and Watch 3 Pro reminders. See also the [D399 resolution check](watch-resolution.md).
- B191 is a routing entry. The Android `IOTDeviceManager.isEssentialNoteDevice` checks the product configuration. The Flutter snapshot includes `nt_essential_note_utils.dart`, a scan-block message and the Essential setup prompt. [Nothing identifies Essential as the companion](https://us.nothing.tech/products/ear-note). The picker offers links to the [Android](https://play.google.com/store/apps/details?id=com.nothing.napkin) and [iOS](https://apps.apple.com/app/id6770790125) listings. This counts as partial because the PWA cannot perform native pairing or launch a verified Essential session. The user can still opt into the existing experimental read-only web check.
- `AdvanceEQFragment` and `ShareDialog` expose rename and QR sharing. The local editor limits new names during renaming to 16 UTF-16 units. Existing longer names remain readable. The system share sheet requires explicit action and a browser that can share files.

### Multipoint

Android's EarDualList and DualConnectViewModel describe the three-byte page header and owner/connection fields. Ear (web)'s [Bluetooth implementation](https://github.com/radiance-project/ear-web/blob/108c85457722f10475873f84425964cc0414bd1f/res/js/bluetooth_socket.js) corroborates the offset and secondary connection requests.

| Command | Direction | Interpretation |
| --- | --- | --- |
| C028 | Read | Send the number of unique hosts collected so far. The reply starts with two page bytes and a record count. |
| F01B | Write | One connect flag, then the six address bytes from the selected peer, in received order. |
| E006 | Event | Read the dual switch again. |
| E00E | Event | Refresh the visible list after a host connection change. |

The low nibble of each record reports connection and the high nibble identifies the owner. The six address bytes precede a byte length and a UTF-8 name. The high bit of the length marks a clipped 31-byte name. Stop on no new addresses. Malformed pages, missing evidence of ownership and incomplete reads disable connection changes. No addresses are rendered or persisted. An acknowledgement alone never establishes a successful change. Independent peer deletion remains unsupported.

The removal dialog at 0x36a04cc and 0x36a0fac explicitly describes a permanent removal requiring another pairing. The handler at 0x36a062c reaches a different F066 builder at 0x36a0d4c. The caller appears to pass a list of one peer. The order and meaning of the reply codes, protection of the owner, and persistence across power cycles are unconfirmed. The PWA never sends this command. The D399 9092 route also has more than one context. The crown and quick gesture assignment builders share it. The switch implemented for quick gestures uses 90C5 separately.

### Gesture routing and simulated readback

In Android's ear_white_list, call operations are nested in the same gesture as media actions. The callControlsButton field routes them to button 9 on B172, B187 and B189. Media uses button 1. This distinction adds six independently configurable slots, including the separate no-action option on each. ControlConfigurationEntity maps 20, 21 and 22 to ANC/off, transparency/off and ANC/transparency. Ear (1) excludes selection and Ear (stick) lacks transparency.

For an offline check without the APK, pass the combined inventory JSON from the audit to `node scripts/research/replay.mjs` as its first argument. It compares each run against the counts and per-reference results in that file.

The [replay harness](../../scripts/research/replay.mjs) uses all 42 bundled audio configurations across 28 hardware references. A synthetic serial peer reports a battery level, a version and the gesture slots from each configuration. It checks every F003 write and sends a fresh C018 report through the normal fragmented frame decoder. The 665 writes cover 458 distinct tuples, excluding platform-specific operations, fixed gestures and submenus. Repeated rules account for the difference. Three additional checks compare watch product codes, dimensions and protocol numbers. This confirms routing against fixtures. Device acceptance, timing, proprietary services and physical behaviour require separate testing.

### Standby, detail enhancement and recording

- B175, B186 and B198 expose powerOffTime. The ARMv7 read site at `0x2011ff0` and setter at `0x3567478` refer to C011 and F00B. The builder at `0x356753c` preserves a selector and uses two masked duration components. The browser accepts only a three-byte report with selector 0 or 1, a known low byte and zero high byte. Four durations are listed by [CMF Headphone Pro](https://support.nothing.tech/hc/en-us/articles/38910350527889-How-long-does-it-take-for-CMF-Headphone-Pro-to-power-off-automatically) and [Headphone (a)](https://support.nothing.tech/hc/en-us/articles/44186025415953-How-long-does-it-take-for-Nothing-Headphone-a-to-power-off-automatically) support. The [Android duration enum](audio-v8.md) adds 180 minutes. Verify the selector and duration on hardware.
- B192 detail enhancement follows TWSDeviceExtKt.detailEnhancement and DetailEnhancementEntity. C069 and F069 carry a switch and level 0–2. The browser checks mode conflicts before writing. Its presence does not make the main precision curves writable.
- TWSDevice, RecordingUtils and AudioRecordViewModel dispatch E018 to Android's Essential integration. Only a two-byte request with the documented flags is shown. A start request cannot grant access to audio. A fresh stop request can finish a memo started by the user. Ear (3) and Ear (3a) support manual local WebM notes. No Android callback, account sync or background capture is emulated.

### Additional serial checks

The same run replays 163 noise mode changes, 178 preset selections, 127 bass changes and 128 chime start or stop requests. Another 91 cover standby, detail enhancement, speaker virtual audio and night timers. Together with gestures these total 1,352 simulated writes. The simulator checks the actual frames and sends fragmented replies. It does not produce sound.

- `UnknownProduct` and `DeviceNoiseReduction` distinguish mode masks from wire values. The mask bits in ascending order represent strong, medium, weak, adaptive, transparency and off. The simulator returns 253 for adaptive, 254 for transparency and 0 for off. Writes use 4, 7 and 5 respectively.
- `UnknownFunction.getEQList`, `getDiracOpteoEQList` and `UnknownEqualizerViewModel` define separate mode tables. Standard bits correspond to 0, 1, 2, 3, 5, 6, 7. The alternative table maps to 7, 0, 1, 2, 3, 4, 5, 6, 8. This exposes instrument mode on B192, Dirac Opteo on B185 and immersion on B193. The inventory includes the raw diracOpteo field. Every positive EQ mask and ANC mask is checked against the web profile.
- E494 and E495 declare standard EQ mask 31, a custom filter layout, bass type 0 and mutually exclusive modes. `TWSDeviceExtKt.bassBoost` uses an enable byte and strength. The switch preserves a nonzero returned strength within 1–10. Enabling boost or editing EQ requires both night and spatial modes to report off. The available speaker intensities and acceptance of those commands still need hardware verification.
- `whereAmI` and Ear (web) agree on F002. Position 5 sends only an enable flag. IDs 2, 3 and 6 precede that flag for left, right and single-body products. A C002 reply contains a count and pairs of position and flag. Check the same target after each change. An unconfirmed stop leaves the stop button available. No chime is offered on watches, speakers or Ear (note).
- The audio diagnostic records only whether an expected read response was understood. It never requests factory mode. The Flutter references to native recorders and service reports describe separate functionality.

### Version-dependent controls

The profiles use the last two components of Android's wildcard version rules. Ear (2) gates advanced EQ at 1.95 and Ear (stick) at 1.80. Headphone (1) gates the existing Audiodo profile at 1.75. Speaker S and M gate dual connection at 1.49 and 1.41 respectively. An unavailable version leaves the normal response checks in place. Ear (stick) noise reduction requires an explicit compatible version.

### Noise control on Ear (stick)

The B157 table contains three version rules. Only the rule starting at `*.*.2.0` advertises an ANC mask of 33. The device-specific Android check in `IOTEarStickWhite` requires the third version component to equal 2 and disables transparency. The web session asks for mode and level with C01E and selector 03 only after a compatible version response. An absent, malformed or unsupported response leaves writes disabled. The demo uses a simulated 1.0.2.0 version. Ear (stick) still needs verification on a physical device.

The Android `DeviceNoiseReduction` parser separates the active mode (type 1) and the last reduction level (type 2) into three-byte records. The tabs in `ANCViewModel` follow type 1. Type 2 supplies the level to restore when returning to noise reduction. A type 2 event alone cannot confirm a mode change. The web app checks the remembered level against the model before resuming it.

### Local EQ exchange

The Android share path uses earbase/equalizer/qrcode/QRCodeUtil, EQImportScanValidator and AdvanceEQFragment. The app builds a sequence of one-byte type, one-byte length and value records, then applies gzip and standard Base64. These are distinct from Bluetooth packets.

| Record | Content |
| --- | --- |
| 0 | Main curve as successive little-endian float32 triples for gain, frequency and Q. Android accepts one to eight bands. |
| 3 | Optional 48-byte mid-driver curve. The QR parser uses four frequency segments from 5 to 10 kHz. |
| 1 | UTF-8 profile title |
| 2 | Optional UTF-8 Bluetooth device name. Android can require it depending on the product mapping. |

Writable profiles require eight fixed bands with gains within ±6 dB. The local B192 editor accepts one to eight main bands from 20 Hz to 20 kHz and an optional four-band precision curve. Precision segments are 1,250 Hz wide starting at 5,000 Hz. The local B192 parser checks ±15 dB and Q from 0.1 to 10. It keeps both curves through local storage and QR exchange. Other models reject multi-driver records. The shared gain calculation for Bluetooth writes remains unverified. An explicit device tag must match the catalogue Bluetooth name. The editor warns for untagged profiles. Export always uses the factory model name. A renamed device or an app with different model mappings can reject the image.

The [tests](../../tests/eqProfile.test.ts) build a separate binary fixture and exercise corrupt, oversized, untagged and cross-model records. [Browser tests](../../tests/eqProfile.spec.ts) save and reload a PNG offline and check that all four B192 precision bands survive a second QR import. These tests do not establish device compatibility.

### Comparison with native Flutter code

The audio matcher finds 97 distinct candidate immediates near two repeated direct ARM calls. It matches 18 of 22 additional numbers used in the web client outside the indexed DEX constants. E019, E025, E026 and E029 are events. These include the Ear (3) microphone, call transparency and walkie-talkie controls. Number matches are independent of payload validation. Avoid inferring parameter units or setting values from a call site alone.

## CMF watches

| Product | Model code | Screen | Dial protocol | Find device | Weather | DND | Widgets |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Watch Pro D395 | 82D5BB72 | 410 × 502 | 1 | 1 | 1 | 1 | — |
| Watch Pro 2 D398 | 34F72851 | 466 × 466 | 2 | 2 | 2 | 1 | 1 |
| Watch 3 Pro D399 | 335BBD62 | 466 × 466 | 3 | 2 | 2 | 2 | 2 with overlays |

These numbers are protocol selectors from watch_white_list. They are distinct from Bluetooth command IDs. D399 has ten additional version-specific records including widget selectors 3–6. The global and Chinese tables do not supply a D399 finish ID. A default photo is representative.

The PWA reads the standard Battery Service 180F / 2A19, including notifications where available, and Device Information 180A / 2A24, 2A26, 2A27 and 2A28. It checks for the vendor service without issuing private writes. These standard characteristics may be absent.

WatchPluginImpl separates the FFF0 data service (FFF1 notifications, FFF2 writes), the FFD0 pairing service and a dedicated watch-face transfer service ending in FFE0. Both WatchCommandParser and NothingWatchCommandParser treat a frame starting with F5 as an eleven-byte header followed by the declared payload. The other header fields are unsigned 16-bit big-endian integers.

| Offset | Meaning |
| --- | --- |
| 1 | Payload length, excluding the eleven-byte header |
| 3 | Command family |
| 5 | Fragment count |
| 7 | Fragment index |
| 9 | Command within the family |

The parser combines the fields at offsets 3 and 9 to identify a message. The Java description map starts empty. Flutter references include alarm, watch face, quick reply, weather and widget proxies. See [Gadgetbridge](https://gadgetbridge.org/gadgets/wearables/nothing/) and the [independent Watch Pro 2 protocol notes](https://github.com/joshuapassos/CMF-Watch-Pro-2-BLE-Protocol) for separate observations. Those sources associate alarms with family 0063 and DND with 0099. Their findings do not establish that a new browser session is authorised, or that a different watch accepts the same payload.

### Experimental owner session

The [command channel](../../src/device/cmf/channel.ts) implements the existing-owner exchange described by [Gadgetbridge](https://codeberg.org/Freeyourgadget/Gadgetbridge/src/branch/master/app/src/main/java/nodomain/freeyourgadget/gadgetbridge/service/devices/cmfwatchpro) and the [D398 protocol notes](https://github.com/joshuapassos/CMF-Watch-Pro-2-BLE-Protocol). Android command sites are recorded in [the static index](commands.md). All three watches share the candidate session format. Each needs hardware validation. No APK, device key or private capture is bundled.

- The dashboard does not subscribe to FFF1 or write FFF2 simply because FFF0 is present. Automatic access requires a selected D398 with a saved pairing for the same Bluetooth ID and automatic reconnection enabled. Other sessions require user action. D398 can also request [first pairing with wrist confirmation](watch-pairing.md). The service diagnostic remains independent.
- Web Crypto imports non-exportable session keys. The input field is cleared after submission and temporary key byte arrays are cleared on completion or cancellation. JavaScript cannot guarantee erasure of strings or prevent browser password managers. Use a trusted origin. No server pairing, account request, firmware operation or background reconnect is involved.
- [F5 framing](../../src/device/cmf/frames.ts) checks lengths, order and CRC per fragment. Commands are serialized. A read timeout blocks only the matching reply until the delayed value is discarded or the session ends. Missing write acknowledgements can close the session. Settings require a valid CMF battery report or the D398 fallback below.
- [D398 startup](watch-pairing.md#after-pairing) can enable controls with partial access when the authenticated watch returns a four-byte firmware reply and exposes a standard Bluetooth battery level. During a D398 session, only a valid CMF report supplies the displayed percentage. Photo transfers require a fresh CMF reading. Retrying the read leaves the clock alone. A separate manual time check requires explicit seconds on D398, with a lag of five seconds to five minutes. An authenticated D398 can also attempt a user-confirmed history transfer while waiting for the battery. D395 and D399 retain the one-to-five-minute lag requirement. All checks expire after 90 seconds. Moving backwards can reset a watch. Skip the check if uncertain.
- Changes to wake, call reminders, list order, alarm time or state and reminder intervals require an unchanged fresh snapshot, acknowledgement and matching readback. The editor preserves other entries and unknown flags. Compatible D395 and D398 alarms support weekday editing, duplication and removal. Labels are limited to 32 UTF-8 bytes. Quiet periods are editable when both offsets represent whole minutes. It accepts a maximum of five alarm slots. Reminder interval byte order must have one plausible interpretation. Sports can be promoted without introducing or removing IDs.
- The width and payload of a goal or unit setting come from the public references. Units and goals have known compatibility issues on D398 1.0.0.46 and 1.0.0.51. ACK-only paths ask for a visual check. Monitoring controls do not edit alert thresholds. A notification test uses the v1 format for D395 and D398. D398 and D399 can also query the installed dial list. There is no dial list write.
- The local music panel handles playback, track and volume events from the watch and sends only a generic track number, playback state and volume. The browser controls its own audio element. Closing the player revokes its object URL. It has no access to other apps.
- A separate user action starts a [history transfer](../../src/device/cmf/transfer.ts). D395 waits for transfer metadata. D398 uses a sync trigger and accepts early records as described [below](#local-activity-and-live-pulse). D399 receives a stream directly after the initial request. See [record formats and aggregation limits](history-v7.md) for daily steps, sleep, stress, workouts and score handling. Daily totals exclude separate workout summaries. A separate opt-in retains up to 50,000 GPS points from FFFF A05A for that transfer only. Each record contains little-endian seconds, longitude and latitude in ten-millionths of a degree. GPX export omits ambiguous overlaps and splits gaps over one minute.
- The [D398 reference](https://github.com/joshuapassos/CMF-Watch-Pro-2-BLE-Protocol) documents 57-byte contacts, quick reply entries, profile values, weather and widget groups. The Android FFFF 9073 read site at `0x1f5d854` builds a one-byte zero query. Only complete lists with distinct IDs can be edited. The app reads again before and after each edit. The [planner](planner-v7.md) explains widget replacements, world clocks, tasks, sleep targets and cycle preferences.
- DND sites at `0x2f90e8c`, `0x1f5f8e4` and `0x3f94c40` support a 0099 query and a one-byte switch. D399 uses a separate 90A2 schedule with stricter record validation.
- Manual Open-Meteo searches use two HTTPS origins with no credentials, no referrer and no automatic positioning. The PWA checks forecast freshness and lengths before encoding 906B. The 141-byte D395 and 199-byte D398/D399 paths require visual confirmation. Unknown icons, missing solar times, incompatible acknowledgements and firmware-specific city fields can prevent a successful update.
- [Node tests](../../tests/cmf.test.ts) exercise records and transport boundaries. [Chromium tests](../../tests/cmf.spec.ts) use a synthetic peer built with Node crypto and zlib. They cover connection, readback, concurrent changes, cancellation on failure, the time guard, history and local media. They cannot establish firmware behaviour.

### Watch photo backgrounds

The bundled watch_white_list declares separate dial protocols. The ARM image contains WatchCustomDialPage, createCustomDialBin and lz4Encode. The [Watch Pro 2 protocol notes, section 11.3](https://github.com/joshuapassos/CMF-Watch-Pro-2-BLE-Protocol) supply the binary layout for D398.

| Reference | Protocol | Display | Thumbnail | Local export |
| --- | ---: | --- | --- | --- |
| D395 | 1 | 410 × 502 | 300 × 368 | PNG |
| D398 | 2 | 466 × 466 | 270 × 270 | PNG, experimental BIN |
| D399 | 3 | 466 × 466 | 270 × 270 | PNG |

To build a portable HTML editor, run `npm run build` then `node scripts/research/dial-export.mjs Cadrans-CMF.html`. This bundles the same editor in one document with embedded fonts and styles. The script does not add it to the deployed PWA. Some mobile viewers cannot run scripts from downloaded files.

The BIN contains two raw LZ4 blocks with little-endian RGB565 pixels. The encoder uses literal runs, so sizes are predictable but compression is minimal. Both blocks were independently decoded with liblz4. Time styling and position are separate transfer parameters. The standalone export sends nothing. Inside an active D398 session, the [photo sender](../../src/device/cmf/photo.ts) accepts only locally generated pixels. It checks battery and an available slot, uses FFE0/1/2, responds to bounded contiguous requests and reads the installed list after completion. Outgoing plaintext photo slices include a four-byte CRC32 trailer. The list may omit sideloaded faces. Verify available space on the watch before transfer. It needs hardware testing. Cancellation, an unexpected offset, 20 seconds of inactivity or a six-minute limit aborts the transfer. No firmware, deletion or replacement path is exposed.

The editor runs with local photos, removes metadata by drawing to a canvas and releases the bitmap on close. Similar screen dimensions do not guarantee interchangeable binary formats.

### Watch Pro 2 record layouts

The [command index](commands.md) includes the offsets of 42 distinct pairs found in complete constant header constructors. For example, the alarm setter at 0x3c2a724 calls a helper at 0x3c2a884 from the enclosing routine. The helper contains a 32-element field and time conversion operations. DND uses the 0099 family in both directions. The labels combine the independent Watch Pro 2 notes with Android feature gates and reader and writer analysis. The native image alone cannot identify which paired model executed a path.

The [offline parsers](../../scripts/research/watch.ts) and [fixtures](../../tests/watchRecords.test.ts) document individual records from those notes. They consume already-decoded values. The separate owner panel uses these layouts after an explicit connection and data request.

| Record | Size | Layout |
| --- | --- | --- |
| Alarm | 40 | Big-endian seconds since midnight, index, enabled, repeat mask, flags, 32 bytes of UTF-8 label. Bit zero represents Monday on compatible 40-byte D395 and D398 alarms. Preserve unknown masks and flags. |
| Stand or water reminder on D395 and D398 | 11 | Enabled, little-endian uint16 interval in minutes, two little-endian uint32 quiet time values |
| Watch 3 Pro reminders | 20 or 21 | Optional status, two flags, interval and two time windows. [V2 read only](watch-interop.md) |
| Daily activity target | 10 | Big-endian uint32 steps and metres followed by uint16 kcal |

The user-initiated channel check inspects the notify, indicate and write properties of private channels and the notify, indicate and read properties of 180D/2A37. It does not subscribe to private channels. A missing grant is reported separately from a missing service. A positive result still requires a supported pairing flow.

### Local activity and live pulse

The Android ARMv7 image references `Nothing GPX DATA`, `/strava.gpx` and GPX track segments. These show a Strava exchange path. They do not establish that the phone app offers file export on every device. The PWA reads user-selected GPX tracks up to 4 MiB. It validates coordinates, omits time calculations when timestamps are missing or reversed within a segment and draws the path without any remote map service. Run `node scripts/research/dial-export.mjs Activite-CMF.html --activity` after the web build for a standalone reader.

The [local reader](../../src/device/cmf/localActivity.ts) handles decoded records from Watch Pro, Watch Pro 2 and Watch 3 Pro. A file has no Bluetooth header or product information. Choose the correct watch and record type. For activity, the reader uses the same model-specific decoder as the live session and keeps the last daily counter by local date. It omits ambiguous units. The other [record layouts](../../src/device/watchData.ts) include eight-byte pulse, SpO₂ or stress samples, five-byte resting pulse and variable-length sleep blocks. The wider resting pulse variant requires an identified D398 Bluetooth record. See [community references and tests](watch-interop.md).

A separate TCX import accepts one Activity in a TrainingCenterDatabase document of up to 4 MiB. It keeps up to 30,000 valid sample times, ignores missing time zones, future dates and readings outside 30–240 bpm, and counts the last value at a duplicate timestamp once. It needs no GPS coordinates. This reader works with existing exports and does not request access to a health account.

The optional Heart Rate service (180D, characteristic 2A37) is separate from the private CMF channel. The web client subscribes on demand to notifications or indications. A read-only characteristic yields one snapshot. If the device advertises both properties but rejects the subscription, a single read can still succeed. Permission refusals stop the request without a fallback. The parser handles 8-bit and 16-bit values and rejects lost contact or incomplete RR intervals. Ten seconds without a valid sample ends the stream. No CMF model is assumed to expose this service.

The latest ordinary pulse comes from the newest valid `0053 0001` pair of little-endian 32-bit UTC seconds and bpm. The reader skips future timestamps and values outside 30–240 bpm. It excludes exercise (`00E0`) and resting (`00DA`) samples from this selection. On D398 the user can opt in to [listen for a new reading](../../src/ui/CmfPulse.tsx) for up to 90 seconds before starting a measurement on the wrist. The listener accepts only samples dated at or after opt-in. It sends no sensor command.

Once the user confirms a D398 sync, the app subscribes before sending `005C 0002` with byte `00`. It sends `FFFF 8005` next and follows a start reply with `FFFF 9057`. Both use byte `A5`. [Wristlore’s Nothing X capture](https://github.com/DaneshSelwal/wristlore/blob/b49a8ec9c2bcc2c519a82700274683bb014cecbb/PROTOCOL.md#L68-L111) documents this sequence. Records can arrive early. Only `FFFF 0005` with status `02` confirms completion. Sync can consume records on the watch. The app merges and deduplicates results within the active session so an empty follow-up leaves earlier measurements available.

The `FFFF A057` header is optional on D398. [CMF Studio observations](https://github.com/sartajpanesar-cpu/cmf-studio/blob/fcc0a2e32ff57991d5c547c6bfde593c3c9b1a11/research/findings.md#L105-L127) suggest its eight bytes can match a recent pulse and timestamp. The field’s meaning remains uncertain. **Détails du transfert** lets the user compare a plausible value from the past 24 hours with the watch locally. Even a match stays out of the pulse display, history and charts.

For D398, the [linked workout query](https://github.com/ArunaK-netizen/cmf_watch_client/blob/01474d12e75267bca859f1697ed5d0dfb22222a2/android/app/src/main/java/com/cmfwatch/companion/ble/WatchCommands.kt#L692-L693) sends `FFFF 9078` with a single zero byte in an existing owner session. The [observed 19-byte layout](https://github.com/ArunaK-netizen/cmf_watch_client/blob/01474d12e75267bca859f1697ed5d0dfb22222a2/android/app/src/main/java/com/cmfwatch/companion/ble/TelemetryDecoders.kt#L629-L648) matches the response handler in Nothing X 3.10.7 ARMv7. Dispatch at `0x3fa98e4` calls the `A078` decoder at `0x3faf7a4`, which reads byte zero at `0x3faf7fc`. The client accepts 30–230 bpm and treats zero as a pending measurement. The [passive listener](watch-interop.md) also handles unsolicited A078 reports and decodes movement counters without a control command. It labels the response with local receipt time. The request comes from the community reference. The Android response handler alone does not establish how to start a sensor or whether a linked workout remains active after the browser connects. No workout control, continuous polling or local hardware validation is implied.

## Limits for a browser client

- Bluetooth discovery and reconnection require a browser grant. Android's bonded-device list, audio route controls and system tile are native APIs.
- D395 and D399 require an existing owner key. D398 first pairing, face uploads, full workout transfers and version-specific health records still require physical validation of this client.
- Notification mirroring, call state, contacts, calendar access, health sync and background workers need separate permissions or platform integrations. A PWA cannot assume the same access.
- Hearing calibration, EQ sharing, connected accounts, voice services and content catalogues have dependencies outside the local Bluetooth protocol. The offline analysis used no account data or private service calls.
- Tests use fixtures and simulated devices. Before enabling more controls, verify read-only responses on each revision and confirm changes by a fresh read on the same connection. Never interpret silence or a write acknowledgement as success.
