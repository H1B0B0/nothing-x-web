import { test } from "node:test"
import assert from "node:assert/strict"
import { watchFromQr } from "../src/device/watchQr.ts"
import { watchModels } from "../src/device/watchModels.ts"

const sample = "https://example.invalid/watch?M=020000000001&P=34F72851&C=19"

test("Watch Pro 2 maps decimal C to the hex catalogue suffix without returning any QR identifiers", () => {
  const expected = {
    model: watchModels.find((watch) => watch.id === "D398"),
    color: "orange",
    image: "/variants/D398-orange.webp",
  }
  assert.deepEqual(watchFromQr(sample), expected)
  assert.deepEqual(watchFromQr("http://example.invalid/#/?C=19&P=34f72851&M=0aabcdef4321"), expected)
  assert.equal(watchFromQr(sample.replace("C=19", "C=16"))?.color, "black")
  assert.equal(watchFromQr(sample.replace("C=19", "C=21"))?.color, "blue")
  // 13 decimal is 0D, an unmapped finish. Do not interpret it as hexadecimal 13.
  assert.equal(watchFromQr(sample.replace("C=19", "C=13"))?.color, undefined)
})

test("Watch Pro supports padded single-digit finishes and Watch 3 Pro has no confirmed colors", () => {
  const first = watchFromQr("https://example.invalid/?M=020000000001&P=82D5BB72&C=2")
  assert.equal(first?.model.id, "D395")
  assert.equal(first?.color, "silver")
  assert.equal(first?.image, "/variants/D395-silver.webp")
  const third = watchModels.find((watch) => watch.id === "D399")!
  assert.deepEqual(watchFromQr(sample.replace("34F72851", "335BBD62")), {
    model: third,
    image: third.image,
  })
})

test("reject malformed URLs, oversized inputs, unrelated products and field ambiguity", () => {
  for (const raw of [
    "",
    "D398",
    "javascript:alert(1)",
    sample.replace("https", "file"),
    sample.replace("example.invalid", "person@example.invalid"),
    sample.replace("example.invalid", ""),
    sample.replace("example.invalid", "["),
    sample.replace("example.invalid", "exa#mple.invalid"),
    sample.replace("watch", "a".repeat(1024)),
    sample.replace("watch", "watch\\"),
    sample.replace("watch", "wa\ntch"),
    sample.replace("watch", "wa\0tch"),
    sample.replace("watch", "##"),
    sample.replace("34F72851", "34F7#2851"),
    sample + "#other",
    sample + "&M=020000000002",
    sample + "&P=34F72851",
    sample + "&%43=19",
    sample + "&extra=1",
    sample.replace("?M=", "?m="),
    sample.replace(/M=.*?&/, ""),
    sample.replace(/P=.*?&/, ""),
    sample.replace("&C=19", ""),
    sample.replace("020000000001", "01234"),
    sample.replace("020000000001", "ZZ0000000001"),
    sample.replace("34F72851", "34F7285113"),
    sample.replace("34F72851", "7D46E5"),
    sample.replace("34F72851", "00000000"),
    sample.replace("34F72851", String(parseInt("34F72851", 16))),
    ...["", "0x13", "ff", "19.0", "1e1", "+19", "-1", "256", "0019"].map((c) =>
      sample.replace("C=19", "C=" + c),
    ),
  ])
    assert.equal(watchFromQr(raw), undefined, raw)
})
