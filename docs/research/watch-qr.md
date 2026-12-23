# CMF watch QR identification

The camera scan path in the [Nothing X 3.10.7 Android snapshot](README.md) provides static evidence. The following offsets refer to its ARMv7 Flutter library. We have tested synthetic codes only.

- The routine at `0x37062a0` checks HTTP and HTTPS prefixes, removes a hash marker and parses a URI. The lookups at `0x37063d8`, `0x370640c` and `0x3706440` check for `M`, `P` and `C`.
- The address in `M` is used by the native scan flow. The [web parser](../../src/device/watchQr.ts) checks for twelve hexadecimal characters and discards the address.
- `P` is the eight-character product prefix. The code at `0x3706500` through `0x3706558` passes it through string normalization. Only `C` goes through integer parsing at `0x37065ac`, conversion to base 16 at `0x37065e0` and zero padding before concatenation. For example, decimal 19 gives suffix `13`. With prefix `34F72851`, this identifies an orange Watch Pro 2 in the [catalogue](../../src/device/watchModels.ts). Unmapped finishes use an illustrative image.

The PWA accepts a bounded subset with exactly three fields, a decimal color byte, no credentials and no extra data after the query. It never follows the URL. The result contains only public catalogue data. The code provides a model suggestion. It grants no Bluetooth access and cannot confirm the identity or ownership of a watch. The browser still requires its own permission. Initial owner pairing remains in the official app, with confirmation on the watch.
