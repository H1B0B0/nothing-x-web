# Watch 3 Pro screen resolution

In an existing CMF session on Watch 3 Pro (D399), choose **Écran → Lire la résolution de l’écran**. The status shows the resolution from a matching reply. Opening the panel makes no request. This check is independent of the catalogue dimensions and the watch face list.

[CMF Watch Utils](https://cmf.arnv.dev/devices/cmf-watch-pro-3/data-sync/) describes the resolution handler at `0x100C6B88` on firmware 1.0.1.77. Its [verification notes](https://github.com/fmctools/cmf-watch-utils/blob/d64b763f226ff96d052d0ef83112d7234d69f875/site/src/content/docs/devices/cmf-watch-pro-3/status.md) report that an empty request went unanswered. The one-byte query and six response words come from static analysis.

The PWA requests `FFFF 907F` with the single byte `00` and expects `FFFF A07F`. Only the exact 12-byte layout interpreted as six little-endian unsigned words `466, 466, 466, 466, 360, 360` is accepted. The last two pairs are checked for consistency and have no assigned meaning in the UI. The query makes no changes to the screen or installed faces.

The little-endian interpretation and the positive reply still need confirmation on physical hardware. Unexpected data yields an error. The PWA never substitutes the catalogue value or retries with a different payload. Unit and browser tests use simulated replies.
