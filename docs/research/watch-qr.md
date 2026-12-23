# CMF watch QR identification

The camera scan path in the [Nothing X 3.10.7 Android snapshot](README.md) provides static evidence. The following offsets refer to its ARMv7 Flutter library. We have tested synthetic codes only.

- The routine at `0x37062a0` checks HTTP and HTTPS prefixes, removes a hash marker and parses a URI. The lookups at `0x37063d8`, `0x370640c` and `0x3706440` check for `M`, `P` and `C`.
- The address in `M` is used by the native scan flow. The [web parser](../../src/device/watchQr.ts) checks for twelve hexadecimal characters and discards the address.
- `P` is the eight-character product prefix. The code at `0x3706500` through `0x3706558` passes it through string normalization. Only `C` goes through integer parsing at `0x37065ac`, conversion to base 16 at `0x37065e0` and zero padding before concatenation. For example, decimal 19 gives suffix `13`. With prefix `34F72851`, this identifies an orange Watch Pro 2 in the [catalogue](../../src/device/watchModels.ts). Unmapped finishes use an illustrative image.

The PWA accepts a bounded subset with exactly three fields, a decimal color byte, no credentials and no extra data after the query. It never follows the URL. The result contains only public catalogue data. The code provides a model suggestion. It grants no Bluetooth access and cannot confirm the identity or ownership of a watch. The browser still requires its own permission. Initial owner pairing remains in the official app, with confirmation on the watch.

## When to scan

The [Watch Pro 2 guide, page 27](https://cdn.shopify.com/s/files/1/0585/5258/2321/files/Watch_Pro_2_User_Guide.pdf?v=1745468069#page=27) lists nearby device selection and scanning the watch display as alternatives. The download QR in the manual points to the companion app. No documented command to bring up the pairing QR remotely was found. Leave an existing association intact and select the model directly if the watch shows no code.

The three observed fields contain no owner key for private CMF data. Scanning does not activate the optical sensor. A watch that exposes the standard Heart Rate service can supply [direct readings](../../README.md#activity-and-heart-rate) independently of the QR.

## Camera privacy and fallback

The PWA requests video only after a tap, preferring the rear camera on phones. Use HTTPS or localhost. The production server limits camera access to the site itself. The decoder runs locally and can work offline once the app has cached its assets. The app saves no frames, raw codes or addresses. It stops the stream on a result, cancellation, panel closure, app backgrounding, camera loss or a one-minute timeout. A late permission grant is released immediately. Image import remains available without camera permission.

[Browser tests](../../tests/watchCamera.spec.ts) feed synthetic video through the production decoder. They cannot establish how a real watch displays its code in different firmware versions.
