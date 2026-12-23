# Audio status notifications

The [Nothing X 3.10.7 command index](commands.md) names E005 as the game mode event and C041 as the low latency read. The PWA uses E005 to request C041. It makes no assumption about the event payload.

[Ear (web)](https://github.com/radiance-project/ear-web/blob/108c85457722f10475873f84425964cc0414bd1f/res/js/bluetooth_socket.js#L1544-L1626) identifies the two Audiodo events and the scene numbers.

- E019 with one byte equal to 0 or 1 requests a fresh C05A profile status on B170, B173 (including B201), B175, B184 and B192. B170 keeps its existing minimum version of `*.*.1.75`.
- E029 carries the spatial status and scene on B192. The PWA accepts two bytes. Status 0 clears the scene, 1 means enabled and 2 means head tracking. Scenes 1 through 5 are Standard, Club, Concert Hall, Live House and Studio B. A change to the reported spatial mode or activation of Flat EQ clears the previous scene. Display is read-only.

The session batches notifications for each requested read over 80 ms. It only repeats a query already issued for that device. A normal refresh or verification of a user change can satisfy the pending read. These notifications never issue writes.

Run `node --test tests/audioV8.test.ts tests/session.test.ts` for simulated frames and serial sessions. Availability and timing on physical devices still need verification.


## Ear (3) case version

In Nothing X 3.10.7, `IOTProductDeviceEarThree` identifies B173 and overrides `hasCaseUpdate()`. The `BaseFirmwareViewModel.initViewModel` coroutine requests `GET_BOX_VERSION` (C05C) with no payload. Its display reads the first four bytes in order, then four optional controller bytes. The browser requests this only when opening or refreshing settings on the B173 profile, skipping a known B201 revision. It accepts exactly four or eight bytes. A zero case version or any FF byte is treated as unknown. Four trailing zeros omit the controller version. The separate earbud firmware response C042 still governs feature gates. No update, download or installation operation is included.

## LED and ANC notifications

`ProtocolConstant` labels E00B as LED color sync and E00C as personalization sync. The app treats these as hints to re-read C017 on Ear (1) or C020 on Ear (2), respectively. A pending LED edit remains visible while the device reports its latest values. The test only checks read routing and does not establish that every firmware emits the events.
