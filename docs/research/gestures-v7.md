# Gesture defaults and paired controls

## Evidence

Nothing X 3.10.7 ships a hexadecimal `defaultControl` field per firmware configuration in `ear_white_list.json`. Its first byte counts four-byte records, ordered by side, physical button, gesture and action. The side is significant. For example, on Ear (open), holding the left earbud lowers the volume and holding the right raises it. Ear (stick) switches from these asymmetric defaults to noise control on the x.x.2.x firmware branch.

The [default audit](../../scripts/research/gesture-defaults.mjs) compares all editable slot defaults against the Android records. From the repository root, run the following with a local copy of the JSON from the [pinned build](README.md).

```sh
node scripts/research/gesture-defaults.mjs /path/to/ear_white_list.json
node --test tests/gestures.test.ts
```

The audit covers 292 editable entries in 41 rules across 27 hardware references. The 14 remaining entries are fixed Ear (1) double taps and Ear (3a) gesture 12. Neither has a matching configurable action group in the Android tables. Ear (note) has no default configuration. B195 and B197 fall outside this snapshot and have no default restore option.

## Web behavior

**Commandes** shows a preview of changed gestures under **Gestes par défaut** for the selected group. On earbuds with different assignments, **Copier depuis la gauche** or **Copier depuis la droite** previews changes to the selected earpiece. Copying can reverse a volume shortcut, so review the changes before confirming. The controls disappear when no changes apply.

Android's `ControlConfigurationEntity.obtainDataPacket` serializes a count and a list of operations. The PWA requests C018 before sending a group change, checks the entire snapshot and regenerates the proposed changes from the current model and firmware. Only changed slots are included in F003. The subsequent C018 check compares every slot by address and value, regardless of record order. A device may accept part of the list. A failed check displays a warning and never triggers an automatic rollback.

A group must have a complete, unambiguous set of recognized slots. The case and its call context use different button IDs. An unsupported shortcut blocks a group change and requires confirmation before individual replacement. Android's `ControlGestureViewModel.addNewsControl` checks Nothing OS support. `ConnectViewModel` dispatches E014 value 31 to the phone's news service. The browser only displays a one-byte request for that action in **Commandes**. It cannot run the phone's news, radio or Essential Space services.

The test suite includes a synthetic serial peer, malformed and stale snapshots, partial application, device-specific defaults and a narrow-screen browser flow. Batch acceptance, fixed gestures and service integrations still require model-specific hardware checks.
