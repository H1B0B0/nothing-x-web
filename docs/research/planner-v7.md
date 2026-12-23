# CMF settings and personal data

These notes refer to Nothing X 3.10.7 ARMv7 and the public [CMF Watch Client command definitions](https://github.com/ArunaK-netizen/cmf_watch_client/blob/01474d12e75267bca859f1697ed5d0dfb22222a2/android/app/src/main/java/com/cmfwatch/companion/ble/WatchCommands.kt). The PWA uses independently written TypeScript. The test watch is synthetic. No real device, account or live Nothing service was used for these tests.

## Editing safeguards

The user opens a previously paired owner session. An explicit read requests one record or list. A change requires a confirmation, a second read identical to the first, a validated replacement, a matching reply and a final read identical to the replacement. The planner accepts empty or zero acknowledgements and exact echoes. A reply alone cannot confirm a change. Device normalization or late replies can still make an applied change appear unconfirmed. Always inspect the watch before retrying.

Every planner entry below uses family FFFF with a zero byte for the candidate read and the matching A0xx reply. Availability of a setter does not prove that a watch supports the corresponding read. If a watch only supports push from the official app, the panel cannot edit it. A timeout ends the session. No background scan of these commands occurs.

| Feature | Hardware | Evidence and constraints |
| --- | --- | --- |
| World clock | D398, D399 | 906F. A nonempty array of at most 20 unique city IDs establishes the byte order. Public descriptions disagree on endianness. The [125-city catalogue](../../src/device/cmf/cities.ts) supports browser time previews. The watch may have a different catalogue. The app does not set daylight saving rules or remove the last city. |
| Task reminders | D398, D399 | 9072 builders at 0x1f70c80 and 0x37331d8. Up to 40 distinct tasks, 150 UTF-8 bytes per title and a 4096-byte transport limit. The record carries a big-endian timestamp, completion flag and recurrence. The weekday mapping follows the alarm convention and requires hardware validation. These are watch tasks, separate from calendar sync. |
| Cycle settings | D398, D399 | 9071 builder at 0x1fc0b4c. Requires consent before showing a valid 23-byte record. Changes to prediction, notifications and durations preserve all three recorded dates and individual alerts. No initial setup, clinical predictions or health service sync. The separate D399 switch flag varies by release. Only the flag in the record is edited. |
| Sleep target | D398, D399 | 9074 read at 0x3a17640, write at 0x3a10934. Little-endian minutes in the range 240 through 1440. Separate from advanced sleep monitoring. |
| Home screens | D398 edit, D399 compatible reads | 906D at 0x361c34c and 0x361c6c4. The [widget registry](https://github.com/ArunaK-netizen/cmf_watch_client/blob/01474d12e75267bca859f1697ed5d0dfb22222a2/android/app/src/main/java/com/cmfwatch/companion/features/WatchWidgetCatalog.kt) describes a four-slot grid. Up to seven compatible D398 pages can be reordered, looped or edited. Replacements preserve slot width. Sports and full-page records remain intact. D399 has a different selector and never enables layout writes. |
| Scheduled Do Not Disturb | D399 | 90A2. Read at 0x308b890 and write at 0x399e408. The named fields at 0x399e054 through 0x399e1d0 correspond to two switches and four times. The reader at 0x3f61c08 consumes the switches at 1 and 2, then little-endian 32-bit values at 3, 7, 11 and 15 for start hour, start minute, end hour and end minute. Only the full 19-byte layout with mutually exclusive flags is editable. Overnight schedules are allowed. Phone DND sync is unavailable. |
| Quick gestures | D399 | 90C5. Get at 0x308b254, set at 0x373ccf8. A0C5 status check at 0x3f57a20, switch read at 0x3f6191c. Only an exact two-byte switch response enables changes. Custom actions and AI shortcuts are separate. |

## Other controls

- The D395 and D398 weekday mask uses Monday at bit 0 and Sunday at bit 6. Zero is a one-off alarm. The Android writer near 0x3c2add8 separates it from the next flag byte. See [Gadgetbridge Alarm](https://codeberg.org/Freeyourgadget/Gadgetbridge/src/branch/master/app/src/main/java/nodomain/freeyourgadget/gadgetbridge/model/Alarm.java) and the [D398 protocol notes](https://github.com/joshuapassos/CMF-Watch-Pro-2-BLE-Protocol). Copies and removal require contiguous indexes, recognized flag values, clean labels and one to five entries after the change. The first alarm must already exist. Extended records cannot be edited.
- The contact picker appears only on supporting browsers. A click requests one contact's name and numbers. The user selects a number and confirms before any transfer. Closing the list discards the selection. Manual entry remains available. Quick reply edits are limited to 120 UTF-8 bytes.
- The weight selector converts integer pounds to whole kilograms for the existing activity profile. It does not write a watch display-unit preference.
- A 32-byte A06B weather request is never an acknowledgement. On timeout after a completed send the UI reports that delivery is unconfirmed.
- The [D398 transfer observations](https://cmf.arnv.dev/devices/cmf-watch-pro-2/protocol/ble/) describe a CRC32 trailer on outgoing plaintext slices and a shorter list of installed faces. The list may omit sideloaded faces. A matching readback and active index are required for success. D399 only lists compatible records. Verify the available space directly on the watch before transferring a photo.
- **No automatic workout detection command.** The D398 notes label 907A as unbind. Another public implementation and the Android builders near 0x308b028 and 0x373e1f0 associate it with sport recognition. The PWA sends neither variant while the conflict is unresolved.

See [record tests](../../tests/cmfPlanner.test.ts), [alarm tests](../../tests/cmfAlarms.test.ts) and [simulated watch flows](../../tests/cmf.spec.ts).
