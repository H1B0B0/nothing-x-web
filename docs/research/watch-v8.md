# CMF shortcuts, alerts and calendar import

The [Android 3.10.7 snapshot](README.md) provides static evidence. These features require the optional owner session. Browser checks use a synthetic watch. Real firmware behaviour remains unverified.

## Watch 3 Pro shortcuts

The page describes a double press of the crown at PP 0xfa27. The crown and wrist actions share family FFFF, command 9092, reply A092. The first byte of a query is zero and the second identifies the control. The crown query at 0x3ac41d4 loads the tagged integer 0x24, which represents 18. The quick gesture query at 0x3aab7a0 uses the selected gesture enum at 0x472a77. The IDs are 49 for wrist rotation and 52 for a shake. A reply is accepted only with a leading 1 and a complete list of eight-byte records for that exact control. The parser at 0x3f635b4 dispatches on the button ID. It distinguishes 18 at 0x3f63608, 49 at 0x3f63cd8 and 52 at 0x3f644dc.

| Record offset | Size | Meaning |
| --- | ---: | --- |
| 0 | 1 | Button ID |
| 1 | 1 | Context index in ascending order |
| 2 | 2 | Little-endian action relative to the context |
| 4 | 4 | Little-endian sport ID for action 5 in the first context. Other fields must be zero. |

- Crown contexts cover idle, calls and music. PP 0xb5ee3 refers to the 25 enum entries at 0x472a86. The serializer subtracts 100 for calls and 200 for music at 0x2fe797c and 0x2fe7aa8. The setter at 0x2fe82f8 prefixes a tagged 1.
- Wrist gestures add exercise and remote camera contexts. PP 0xb5eeb points to 32 entries at 0x472989. The serializer at 0x2fd8ca4 through 0x2fd931c uses the corresponding offsets 0, 100, 200, 300 and 400. The context-relative value 17 is absent in the first context. The setter at 0x2fd93f4 also prefixes 1.
- The [decoder](../../src/device/cmf/quickActions.ts) checks length, ID, context, action and auxiliary value before editing. Codes 6 and 13 have the same stopwatch label in this snapshot. Only 13 is offered for new assignments. Existing assistant, sport and phone-service selections can be retained. Changing these requires a warning because the original action may need Nothing X to restore it.

Only the chosen control is rewritten. The session checks a second snapshot, an acknowledgement and exact readback. The app does not initiate a call, recording, exercise or voice service. Check the actual shortcuts on the watch before relying on them.

## Messages and alerts

The notification builder at 0x3f8d3b4 emits 0065 0001. The earlier index skipped a local stack store before the header. The text path at 0x3f8ce90 serializes the icon, flags, time, title length, title and message. The separate 906E path at 0x3f687a8 is for quick reply results. See also [Gadgetbridge's watch implementation](https://codeberg.org/Freeyourgadget/Gadgetbridge/src/branch/master/app/src/main/java/nodomain/freeyourgadget/gadgetbridge/service/devices/cmfwatchpro/).

D399 advertises appNotificationProtocol 2. That field also appears in the Android lock-screen permission path at 0x2fe7344. Acceptance of the common text format needs hardware confirmation. A D399 user must send a fixed test message, obtain a valid acknowledgement and confirm that the text appeared before the UI offers a custom message. Acknowledgement alone does not establish display. No phone app names or external notifications are read.

Battery forwarding is off by default. It requires the same visible test on all three models. Only transitions between consecutive reports from the same audio session are eligible. No alert is sent for historical data. Automatic messages contain only the catalogue name and battery status. Switching away from the watch, hiding the page, expiry or disconnection ends the session. Alerts are throttled to one per 30 seconds.

## Calendar interoperability

The browser accepts a local UTF-8 iCalendar file and presents upcoming events as one-time reminders on D398 and D399. It ignores descriptions, links, attachments, locations, alarm components, all-day events, recurrence and cancelled entries. It validates UTC, floating local and browser-supported time zones, including ambiguous or skipped local times. No named calendar source or event identifier is sent to the watch. Review titles and local times before sending. Export includes only active upcoming one-time reminders as transparent events without alarms.

Import uses the existing 9072 task list with stale-read protection. It preserves unrelated tasks and never deletes meetings when importing a new file. Matching title and start time are deduplicated. Limits are 1 MiB, 1,000 parsed events, 100 upcoming candidates, 40 watch reminders and 4,096 bytes per list. The separate 9093 calendar transfer at 0x1f26908 and 0x1f2ac50 is absent from the write path. The semantics of replacement, deletion and recovery have not been verified. Calendar sync stays unimplemented in the matrix.

[Calendar tests](../../tests/calendar.test.ts) · [Crown tests](../../tests/crown.test.ts) · [Gesture tests](../../tests/quickActions.test.ts) · [Browser simulation](../../tests/cmf.spec.ts)
