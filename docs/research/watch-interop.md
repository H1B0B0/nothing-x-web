# CMF history interoperability checks

Run `npm run test:cmf` with Node.js 24 for all watch checks, or `node --test tests/watchInterop.test.ts` for the core history examples. The [six checks](../../tests/watchInterop.test.ts) exercise the production [history reader](../../src/device/cmf/history.ts) offline. Each fixture supplies the command identifiers and the decoded payload bytes directly. No Bluetooth access, account, watch or network request is involved.

The byte sequences use synthetic timestamps and either invented measurements or numbers from published unit tests. They were packed independently of the web implementation. No user captures, device identifiers or routes are included. A passing test confirms interpretation of those specific records. It leaves service discovery, owner pairing, message transport and device behaviour unverified.

## Watch Pro · D395

The [Gadgetbridge Watch Pro coordinator](https://codeberg.org/Freeyourgadget/Gadgetbridge/src/commit/818d0b1b97ae0a8ab911d51b78bf319556f6e43c/app/src/main/java/nodomain/freeyourgadget/gadgetbridge/devices/cmfwatchpro/CmfWatchProCoordinator.java#L67-L109) selects the CMF driver. Its [command table](https://codeberg.org/Freeyourgadget/Gadgetbridge/src/commit/818d0b1b97ae0a8ab911d51b78bf319556f6e43c/app/src/main/java/nodomain/freeyourgadget/gadgetbridge/service/devices/cmfwatchpro/CmfCommand.java) and [activity reader](https://codeberg.org/Freeyourgadget/Gadgetbridge/src/commit/818d0b1b97ae0a8ab911d51b78bf319556f6e43c/app/src/main/java/nodomain/freeyourgadget/gadgetbridge/service/devices/cmfwatchpro/CmfActivitySync.java#L143-L325) specify 32-byte activity records and 8-byte pulse and oxygen samples in little-endian order.

The test combines a `0056` counter, a pair of out-of-order `0053` readings and a `0055` reading at the same time as one pulse value. It checks that all four records survive and the most recent pulse wins. The energy unit remains uncertain for this model.

The [maintainer’s Watch Pro observation](https://codeberg.org/Freeyourgadget/Gadgetbridge/issues/4530#issuecomment-5026005) and [independent summary notes](https://github.com/freethinkel/fmc_go/blob/6fc721cba7bba1d3fb3178fea7cdc978c8047df4/docs/cmf-protocol.md#L708-L733) leave bytes 7–25 of a short 32-byte `0057` workout unresolved. We retain the start, duration, sport and end, and can associate separately recorded workout heart rates by time. Unknown calories, steps, distance and average pulse stay absent, including in CSV.

## Watch Pro 2 · D398

The author of CMF Watch Client [describes testing on a Watch Pro 2](https://nothing.community/d/65469) and [reports limitations of remote workout start](https://nothing.community/d/65469/26). The Android project's public test cases supply two independent comparisons.

- [Daily activity variants](https://github.com/ArunaK-netizen/cmf_watch_client/blob/01474d12e75267bca859f1697ed5d0dfb22222a2/android/app/src/test/java/com/cmfwatch/companion/ble/BleUnitTest.kt#L136-L179) cover 1,000 steps with 40,000 calories and a second case of 441 steps with a raw energy value of 31. The PWA displays 40 kcal for the first case. On the second it keeps steps, distance and the standing counter but omits energy. The Android project infers whole kcal there. The record carries no explicit unit.
- [Outdoor run](https://github.com/ArunaK-netizen/cmf_watch_client/blob/01474d12e75267bca859f1697ed5d0dfb22222a2/android/app/src/test/java/com/cmfwatch/companion/ble/BleUnitTest.kt#L325-L365) checks a 54-byte `0057` record with a 30-minute duration, pace, training load and five zone durations. The last four bytes carry an activity score in thousandths according to the [Gadgetbridge fix and regression test](https://codeberg.org/Freeyourgadget/Gadgetbridge/commit/0676d091150bcf5a17ab1199bff7c7aad3d997c8). A 16-bit read would truncate scores above 65.535.

A separate [Watch Pro 2 sleep description](https://github.com/joshuapassos/CMF-Watch-Pro-2-BLE-Protocol/blob/c1e5993fffe40385bdf5e3967abaa0c25293d8f3/README.md#L387-L403) describes the 18-byte header and eight bytes per stage for `0058`. A synthetic 30-minute session includes two minutes awake. Dropping the last stage leaves inconsistent totals and the reader rejects the record.

### Pulse and live workout

The [D398 protocol notes](https://github.com/joshuapassos/CMF-Watch-Pro-2-BLE-Protocol/blob/c1e5993fffe40385bdf5e3967abaa0c25293d8f3/README.md#L381-L403) report a five-byte resting pulse. [CMF Watch Client](https://github.com/ArunaK-netizen/cmf_watch_client/blob/3df64b7f3ac844aa184efa2b8fe1f028f8d22219/android/app/src/main/java/com/cmfwatch/companion/ble/TelemetryDecoders.kt#L109-L130) accepts five or eight bytes. The [Go implementation](https://github.com/freethinkel/fmc_go/blob/6fc721cba7bba1d3fb3178fea7cdc978c8047df4/protocol.go#L232-L241) provides further evidence for the wider format. Our D398 `00DA` decoder requires exactly one valid width across all samples. It rejects ambiguous batches rather than guessing from the first value. The wider form still needs hardware confirmation.

The [three public examples](https://github.com/ArunaK-netizen/cmf_watch_client/blob/01474d12e75267bca859f1697ed5d0dfb22222a2/android/app/src/test/java/com/cmfwatch/companion/ble/BleUnitTest.kt#L480-L501) and [decoder](https://github.com/ArunaK-netizen/cmf_watch_client/blob/3df64b7f3ac844aa184efa2b8fe1f028f8d22219/android/app/src/main/java/com/cmfwatch/companion/ble/TelemetryDecoders.kt#L629-L664) establish `FFFF A078` as a 19-byte report on Watch Pro 2. Heart rate at 0 can be zero while the sensor is acquiring a signal. Decode big-endian kcal at 1 (u16), steps at 3 and metres at 7 (u32). The final eight bytes stay uninterpreted.

The listener is opt-in in an existing owner session. An activity change (`A076`), invalid data, or ten seconds without a report clears the previous reading. The single-read button uses `9078 00`. Listening sends no watch commands. We do not emulate workout control, acknowledge a linkage request or send phone GPS. A watch that requires full phone linkage may never emit these reports. The [browser checks](../../tests/cmf.spec.ts) verify notification routing, opt-in and cleanup with an emulated transport.

## Watch 3 Pro · D399

[CMF Watch Utils](https://github.com/fmctools/cmf-watch-utils/blob/d64b763f226ff96d052d0ef83112d7234d69f875/site/src/content/docs/devices/cmf-watch-pro-3/data-sync.md#L6-L52) documents firmware 1.0.1.77 from static analysis checked against a single device capture. The fixture contains six cumulative `0056` counters. The active time occupies two bytes next to active energy, so a four-byte calorie read would corrupt the result. A seventh record exceeds the documented frame size. The test also checks an empty `FFFF A0C1` course list and a five-byte `00DA` resting pulse. Its timestamp refers to transmission and never selects the latest ordinary reading.

The same reference lists `0160` among Watch 3 Pro history messages. A separate [V3 cycling fixture](https://github.com/ArunaK-netizen/cmf_watch_client/blob/01474d12e75267bca859f1697ed5d0dfb22222a2/android/app/src/test/java/com/cmfwatch/companion/ble/BleUnitTest.kt#L369-L412) describes the extension count and two cycling fields. We exercise that layout through the D399 reader and check that speed never becomes steps. Whether a particular D399 firmware emits this exact variant still needs confirmation.

### On-demand checks

The [V2 reminder fields](https://github.com/StoneHub/CMF-Companion/blob/4555d28dd2c48bd29a277b9337b35bc9d3a861d7/protocol/src/main/kotlin/dev/cmfopen/protocol/Payloads.kt#L252-L287) match the two [command families identified in Nothing X](commands.md). Both analyses are static. Only the Watch 3 Pro uses the V2 reader. The water reply ID is [inferred by the source](https://github.com/StoneHub/CMF-Companion/blob/4555d28dd2c48bd29a277b9337b35bc9d3a861d7/protocol/src/main/kotlin/dev/cmfopen/protocol/Opcodes.kt#L83-L91).

| Setting | Request | Expected reply |
| --- | --- | --- |
| Movement | `FFFF 90E0 00` | `FFFF A0E0` |
| Hydration | `FFFF 90E1 00` | `FFFF A0E1` |

A 20-byte body may have one leading success byte. The reader checks both switches, a little-endian 16-bit interval and four little-endian 32-bit times in seconds after midnight. An unrecognised layout never triggers a retry or legacy write. See [display resolution](watch-resolution.md) and [foreground chime](watch-finder.md) for two more model-specific checks.

## Scope of verification

The [Gadgetbridge model notes](https://gadgetbridge.org/gadgets/wearables/nothing/) cite physical tests of D395 (11.0.0.50) and D398 (1.0.0.46 and 1.0.0.51) and describe D399 as experimental. Independent projects test their own clients. Their results do not establish that the same permissions, pairing flow or event delivery are available through a browser. Public fixtures test our parser. They cannot establish firmware coverage or replace a real radio test.
