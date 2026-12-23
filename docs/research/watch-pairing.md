# CMF Watch Pro 2 pairing

The web implementation is experimental. It has been exercised against a simulated D398, with no physical watch connected to the test environment. [Gadgetbridge](https://gadgetbridge.org/gadgets/wearables/nothing/#cmf-watch-pro-2) reports first pairing on Watch Pro 2. That does not establish support for all firmware versions, Watch Pro or Watch 3 Pro.

## Discovery

[Web Bluetooth](https://developer.chrome.com/docs/capabilities/bluetooth) requires a user gesture and a browser chooser for new devices. The app uses name prefixes, advertised service UUIDs and the Nothing manufacturer ID as discovery hints. See the [community discovery notes](https://github.com/freethinkel/fmc_go/tree/6fc721cba7bba1d3fb3178fea7cdc978c8047df4#troubleshooting). These hints are shared by other devices. The app checks the selected name or model number before using watch features. An explicit wider search is available for renamed watches.

A [previous device grant](https://developer.mozilla.org/en-US/docs/Web/API/Bluetooth/getDevices) can survive even if the watch is powered off. Where the browser supports advertisement events, the picker listens for up to 15 seconds for previously granted watches. Closing or hiding the picker ends the listener. Standard battery or pulse characteristics remain independent of private CMF authorization.

## Confirming on the watch

[Community protocol notes](https://github.com/freethinkel/fmc_go/blob/6fc721cba7bba1d3fb3178fea7cdc978c8047df4/docs/cmf-protocol.md#L811-L842) and the [Android client](https://github.com/ArunaK-netizen/cmf_watch_client/blob/01474d12e75267bca859f1697ed5d0dfb22222a2/android/app/src/main/java/com/cmfwatch/companion/ble/CmfBleManager.kt#L797-L901) describe first pairing and reconnecting as separate flows. The browser needs access to a dedicated D398 service (77D4) alongside the FFF0 command channel. Access to FFD0 alone is insufficient. A grant made before this update may need a new selection.

Use only your own watch in pairing mode. After choosing **Envoyer la demande**, accept the prompt on that watch. A new pairing may invalidate the previous association with Nothing X. A watch that is already bound can decline or omit the setup service. The PWA cannot initiate an Android system bond or force an existing association to end. It never resets the watch or retries a rejected request automatically.

The [pairing client](../../src/device/cmf/pairing.ts) limits the confirmation exchange to 45 seconds. It checks the device reply before entering the normal encrypted session. Early refusal, invalid replies and cancellation stop the exchange. Only successful session authentication permits saving a pairing. Battery checks follow authentication. Pairing never sets the clock, requests health history or changes settings automatically.

## Keeping a Watch Pro 2 connected

The visible dashboard can open a saved D398 association when the exact device connects. The global automatic reconnection preference applies. Hiding the page ends the session and removes health listeners. On return, the dashboard can reopen a previously active saved session. A manual stop or a failed authentication leaves it closed. A new Bluetooth connection after unexpected loss uses the original device grant, never a match by name. Manual keys remain temporary.

An idle saved session checks firmware once a minute with `FFFF 8006` and payload `A5`. [CMF Studio observed repeated replies](https://github.com/sartajpanesar-cpu/cmf-studio/blob/fcc0a2e32ff57991d5c547c6bfde593c3c9b1a11/research/findings.md#L105-L110) on firmware 1.0.0.57. A missed response alone leaves the session open. No health data, settings or time updates are part of this check.

The [Android client](https://github.com/ArunaK-netizen/cmf_watch_client/blob/3df64b7f3ac844aa184efa2b8fe1f028f8d22219/android/app/src/main/java/com/cmfwatch/companion/ble/CmfBleManager.kt#L2104-L2115) can separately request a system bond for phone features. [Web Bluetooth](https://developer.chrome.com/docs/capabilities/bluetooth) exposes BLE GATT. The PWA has no confirmed command for the phone icon on the watch. A version reply alone does not confirm that the watch will send a [find-phone request](watch-finder.md).

## After pairing

A saved association, an authenticated session and a valid battery report are separate milestones. [Tests on D398 firmware 1.0.0.73](https://github.com/joshuapassos/CMF-Watch-Pro-2-BLE-Protocol/blob/c1e5993fffe40385bdf5e3967abaa0c25293d8f3/README.md#L185-L195) showed that some sessions return firmware information but withhold battery and activity until the phone sends the time. This does not tell us whether the watch clock is wrong.

1. After authentication, the PWA accepts a [spontaneous report](https://github.com/freethinkel/fmc_go/blob/6fc721cba7bba1d3fb3178fea7cdc978c8047df4/docs/cmf-protocol.md#L839-L847) during D398 setup. The two bytes must encode a percentage from 0 to 100 and a charge flag of 0 or 1. When the same watch already reports a standard Bluetooth battery level, the PWA can use that percentage with a four-byte firmware reply from the authenticated session. Otherwise it queries the CMF battery directly. Photo uploads always require a fresh CMF reading.
2. Firmware alone never enables settings. While waiting for the battery, an authenticated D398 user can retry the battery request, choose **Écouter le pouls CMF** before taking a reading on the watch, or confirm a [history transfer](README.md#local-activity-and-live-pulse). Sync may consume records and can time out on firmware that requires time first. A failed stream closes the channel to isolate late records. The app can reopen a saved session once without replaying the transfer.
3. Only on explicit confirmation, the PWA can send the current UTC time in seconds and the local offset in milliseconds once per session. A D398 user must report the watch time including seconds at the moment of comparison, check the date and zone, and confirm within 90 seconds. A reported lag of 5 seconds to 5 minutes is required. The lower bound is an application margin for clock rounding and Bluetooth latency, not a hardware guarantee. An invalid observation leaves the connection open. The browser has no independent watch clock reading. **A backwards change can cause a factory reset.** Skip the check if uncertain.
4. After the optional time write, the app checks firmware and battery unless a valid battery notification already arrived. It requests no serial number, location or activity during startup. Reading history remains a separate action.

[Simulated browser tests](../../tests/cmf.spec.ts) cover same-minute observations, clocks ahead of the phone, expired checks, missing acknowledgements, standard battery fallback, opt-in pulse readings, incremental history transfers and delayed notifications.

## Local access

The [local store](../../src/device/cmf/pairStore.ts) protects the new association with AES-GCM using a non-exportable Web Crypto key, a fresh IV and the browser device ID as associated data. The wrapping key and sealed record live in IndexedDB for the same origin. This protects against accidental exposure of a plain key in site storage. Scripts running on the origin can still use the key. Use a trusted build and a personal browser profile.

Close the session before choosing **Oublier sur cet appareil**. Forgetting removes only the local record and cannot restore a previous phone association. Browser storage eviction or permission revocation can prevent later access. Manually entered keys remain session-only. [Synthetic browser tests](../../tests/cmfPairing.spec.ts) cover confirmation, refusal, cancellation, unavailable services, storage and reconnecting.
