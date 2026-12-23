# CMF activity and history reads

The user starts a read in an existing owner session. Records are kept in memory for that view. Routes require a separate opt-in. The tests use synthetic packets and a simulated browser transport. No physical watch was available for this review.

## Session and record formats

- Watch Pro (D395) and Watch Pro 2 (D398) retain the two-step history request. After the ready reply to `FFFF 8005`, the app requests `FFFF 9057` and expects an eight-byte `A057` reply.
- Watch 3 Pro (D399) uses `005C 0002` for battery status. The two-byte reply accepts charge state 3 for full. The pinned app enum at `0x473fb4` also names 2 as trickle charging. Both 1 and 2 display a charging indicator. D399 starts streaming after `FFFF 8005`. The app subscribes before sending that request to catch early records. `FFFF 0005` carries both the ready flag 1 and the completion flag 2. See [CMF Watch Utils, data sync](https://cmf.arnv.dev/devices/cmf-watch-pro-3/data-sync/). The published observations are specific to the firmware studied there.
- A D399 `FFFF A0C1` packet can expose the number of course entries. Only status 1 followed by 32 opaque bytes, a count byte and exactly seven bytes per entry qualifies. This view cannot interpret the plan or generate coaching advice.
- D398 and D399 can request the owner's latest vitality reading using `FFFF 9079` with a zero byte. The `A079` reply must have status 1, a timestamp and points in thousandths. Nine bytes give the total. The 27-byte form adds three intensity scores and three duration fields in minutes. A total above 24 hours is rejected. Availability depends on firmware.

## Interpreting the results

The activity card shows the newest valid `0056` snapshot for each local date. Counters repeated during the day would inflate totals if added together. A watch restart, a firmware that sends incremental intervals or a partial sync may leave a lower figure than the full day. See the [cumulative snapshot observations](https://github.com/ArunaK-netizen/cmf_watch_client/blob/01474d12e75267bca859f1697ed5d0dfb22222a2/android/app/src/main/java/com/cmfwatch/companion/domain/algorithms/StepAggregation.kt).

- The 32-byte form begins with a timestamp and steps. On D395 the view omits distance and energy because units vary. On D398 it displays plausible metres up to five per step. It converts calories to kcal only with at least ten steps and at least 17 calories per step. These checks are heuristics.
- D399 accepts up to six 32-byte records per frame. Active kcal occupy two bytes at offset 12. The two bytes at offset 14 lack a confirmed time unit and stay hidden. The standing counter is at 16 and total kcal at 17. Unknown nonzero trailing data rejects this format.
- When `009D` is present the reader accepts the legacy eight-byte timestamp and bounded stress value. The Nothing X handler at `0x3fb3404` calls the assembler at `0x3fb3508` and the decoder at `0x3fb352c`. The latter processes eight-byte records with two little-endian fields, seen at `0x3fb4934`, `0x3fb4988`, `0x3fb4a88` and `0x3fb4c0c`. The web reader accepts complete records. D399 multi-packet behavior still needs testing. A D399 resting pulse timestamp can represent transmission time.
- Sleep summaries use the local wake date. The view separates deep, light, REM and awake time and omits overlapping intervals within the same day. Awake time is excluded from sleep duration. The reader caps the number of sessions at 96 per day.
- Workout pulse samples from `00E0` stay separate from daytime pulse values. They appear only when the time range identifies one workout. The sport names follow [Gadgetbridge's CMF types](https://codeberg.org/Freeyourgadget/Gadgetbridge/src/branch/master/app/src/main/java/nodomain/freeyourgadget/gadgetbridge/service/devices/cmfwatchpro/CmfActivityType.java). Unknown IDs stay numeric.
- Extended `0160` workouts require exactly `43 + 4 × N` bytes for the count at 42. Fields include load at 18, aerobic and anaerobic effects in hundredths at 20 and 22, recovery at 24 and five zone durations starting at 26. The legacy `0057` summary also carries training details in its 54-byte form. Load for the last seven local calendar days covers only received summaries with that field. VO₂ max remains unconfirmed.

Other references include [Gadgetbridge activity sync](https://codeberg.org/Freeyourgadget/Gadgetbridge/src/branch/master/app/src/main/java/nodomain/freeyourgadget/gadgetbridge/service/devices/cmfwatchpro/CmfActivitySync.java), the [Watch Pro 2 protocol notes](https://github.com/joshuapassos/CMF-Watch-Pro-2-BLE-Protocol), [telemetry decoders](https://github.com/ArunaK-netizen/cmf_watch_client/blob/01474d12e75267bca859f1697ed5d0dfb22222a2/android/app/src/main/java/com/cmfwatch/companion/ble/TelemetryDecoders.kt) and [watch commands](https://github.com/ArunaK-netizen/cmf_watch_client/blob/01474d12e75267bca859f1697ed5d0dfb22222a2/android/app/src/main/java/com/cmfwatch/companion/ble/WatchCommands.kt).

## Watch 3 Pro pulse interval

The D399 feature table enables both `healthInterval` and `heartRateInterval`. Static checks on the pinned Nothing X 3.10.7 ARMv7 image connect the specific heart-rate feature to a read request.

- The `heartRateInterval` feature lookup at `0x2e6f428` stores its value at object offset `0x167` at `0x2e6f4a8`. The branch at `0x35e882c` checks that exact field before calling `0x35e8854`. Its two untagged bytes are `00 01` for `FFFF 908C`.
- The reply dispatch at `0x3fb26a4` handles `A08C`. The interval handler at `0x3fbc6b0` checks status 1 and looks up the second byte as a sensor code. Its sublist at `0x3fbc7bc` covers bytes 2 through 5. The loop at `0x3fbc86c` shifts by eight bits per index and accumulates the result in little-endian order.
- As a cross-check on units, the companion builder at `0x35eca7c` multiplies by 60 and serializes four bytes with `0x1f27fd8` before appending four zeroes. The web app offers a manual read only. The reader accepts a six-byte result or the same result with four trailing zeroes, requires sensor 1 and displays only whole minutes from 1 to 60. These last bounds and the padding rule are conservative app checks pending hardware validation. The configured interval alone cannot confirm that monitoring is running.

## Watch 3 Pro advanced sleep monitoring

Nothing X stores `sleepAdvance` at object offset `0x163` (`0x2e6f394` through `0x2e6f414`). The controller copies this flag to offset `0x37` at `0x35e84e4` through `0x35e8500`. It checks this flag before the call at `0x35e9a8c`. That builder sends a single zero byte with `FFFF 9096` and expects `A096`, as seen at `0x35e9b34`, `0x35e9bac` and `0x35e9c10`. The receive branch at `0x3fb2794` and the sleep monitoring handler at `0x3fbc3ec` show the status byte 1 followed by an enabled byte. The web reader accepts only two bytes and a binary state. This manual query is restricted to D399.

The separate `sleepSwitch` and `sleepMode` flags at offsets `0x16f` and `0x173` belong to a firmware-specific capability entry. Their presence does not establish a distinct query or give them the semantics of `sleepAdvance`. The nearby `90E0` and `90E1` builders identify themselves as stand-up and water reminder queries respectively. The app does not infer a sleep mode from these responses.

## Automatic monitoring switches

The Nothing X `HealthSwitchType` enum cluster at `0x47313d` has four sensor codes. The call sites at `0x35e9d98`, `0x35ea088` and `0x35ea0c8` refer to codes 4 (stress), 2 (SpO₂) and 1 (heart rate) in the table at `0x461c5a`. Code 3 means sport. The builder `0x35e9da8` sends the one-byte sensor code with `009B 0002`. The branch at `0x3fb331c` parses the sensor and binary state using `0x3fb4f10`. The reader rejects any other sensor, unknown state or extra data. Gadgetbridge also labels [the monitoring query](https://codeberg.org/Freeyourgadget/Gadgetbridge/src/branch/master/app/src/main/java/nodomain/freeyourgadget/gadgetbridge/service/devices/cmfwatchpro/CmfCommand.java).

The threshold command `FFFF 9059` remains excluded. The zero byte used in one apparent query also appears in [Gadgetbridge alert configuration](https://codeberg.org/Freeyourgadget/Gadgetbridge/src/branch/master/app/src/main/java/nodomain/freeyourgadget/gadgetbridge/service/devices/cmfwatchpro/CmfPreferences.java) when every alert is off. Its behavior across revisions needs verification before any read.
