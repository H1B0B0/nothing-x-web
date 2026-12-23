# CMF monitoring controls and local reports

This pass builds on the [history and read formats](history-v7.md). The protocol evidence comes from static inspection of the pinned Nothing X 3.10.7 ARMv7 image. The test watch implements synthetic replies. Physical watch behavior and interoperability with future firmware still require validation.

## Watch 3 Pro controls

Both controls require an active D399 owner session. An explicit read displays the current setting. Choosing a change opens a confirmation that names the action. The app reads again to check that the displayed value is still current, sends the requested change once, and checks the corresponding reply. Only status 1 by itself or an exact echo can advance to an independent readback. A verified result requires matching data from that new read. No failed write is retried automatically.

| Setting                   | Query             | Confirmed update format                                       | Readback                                                             |
| ------------------------- | ----------------- | ------------------------------------------------------------- | -------------------------------------------------------------------- |
| Heart rate interval       | `FFFF 908C 00 01` | `01 01`, four little-endian bytes of seconds, four zero bytes | `A08C` with ten bytes matching the sensor, interval and zero padding |
| Advanced sleep monitoring | `FFFF 9096 00`    | `01` followed by a single 0 or 1                              | `A096` with status 1 and the requested binary state                  |

### Pulse interval evidence

The frequency selector uses the pool entry at `0xdac8f` in the UI builder at `0x35ec6a8`. The current duration is divided by 60 at `0x35ec5e4` through `0x35ec5ec`. The list at snapshot offset `0x4495d2` has four integer references. Decoding the signed Dart integer cluster beginning at `0x6dc0b` gives the following mapping.

| Reference | Minutes | Seconds |
| --------- | ------- | ------- |
| 247934    | 1       | 60      |
| 224082    | 3       | 180     |
| 224136    | 5       | 300     |
| 224925    | 10      | 600     |

The selection callback at `0x35ec848` reaches the setter at `0x35ec938`. The two flags at `0x35eca44` and `0x35ecaa0` each untag to 1. The builder multiplies minutes by 60 at `0x35eca7c`, calls `0x1f27fd8` for four little-endian bytes, appends four zeroes at `0x35ecad4` through `0x35ecb38` and uses `908C` at `0x35ecb8c`.

A six-byte reading, a previously unseen duration or a change between reads cannot authorize an update. The pulse interval and automatic monitoring switch are separate settings. The interval control leaves the switch alone.

### Advanced sleep evidence

The setter at `0x35e5b54` converts the selected Boolean to a single bit at `0x35e5be8`, builds the two-byte payload at `0x35e5c08` through `0x35e5c1c` and selects command `9096` at `0x35e5c90`. The callback expects `A096` at `0x35e5cf4` and identifies the operation as `sendSetSleepMon` at `0x35e5d1c`. This setting controls advanced monitoring only. No operation was added for the separate firmware-specific sleep mode and sleep switch flags. The ambiguous `9059` health alert operation also stays excluded.

## Trends and CSV downloads

Daily trends use the most recent date with a reading for the selected metric and the preceding six or 29 local calendar dates. The chart preserves gaps. Each day with an observation contributes equally to the mean, including days with a recorded zero. Selecting another metric can shift the date range. The table gives the values used in the chart. These are summaries of received samples and cannot certify a complete sync.

Daily CSV rows use local calendar dates. Workout CSV timestamps are UTC. Both exports include only a fixed set of fields, use blank cells for unavailable values and require confirmation. Coordinates, account identifiers, owner keys and free text are excluded. Exported files remain on the device until the user removes them. GPS data uses the existing separate GPX flow.
