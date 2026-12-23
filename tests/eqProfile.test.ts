import { test } from "node:test"
import assert from "node:assert/strict"
import { gzipSync, gunzipSync } from "node:zlib"
import { neutralBands } from "../src/device/bands.ts"
import { importProfile, exportProfile, parseProfile, profileBytes } from "../src/device/eqProfile.ts"

test("QR exchange reads independent little-endian records and writes compact data", async () => {
  const bands = neutralBands()
  bands[1].gain = 1.5
  const title = "Écoute"
  const data = Buffer.alloc(98)
  data[1] = 96
  for (const [i, hz] of [55, 110, 220, 440, 1320, 3300, 6600, 13200].entries()) {
    data.writeFloatLE(i === 1 ? 1.5 : 0, 2 + i * 12)
    data.writeFloatLE(hz, 6 + i * 12)
    data.writeFloatLE(1, 10 + i * 12)
  }
  const legacy = Buffer.concat([data, Buffer.from([1, 7]), Buffer.from(title)])
  assert.deepEqual(await importProfile(gzipSync(legacy).toString("base64"), "B173"), {
    name: title,
    device: "",
    bands,
  })
  const tagged = Buffer.concat([legacy, Buffer.from([2, 15]), Buffer.from("Nothing Ear (3)")])
  const encoded = await exportProfile(title, bands, "B173")
  assert.deepEqual(gunzipSync(Buffer.from(encoded, "base64")), tagged)
  assert.deepEqual(parseProfile(tagged, "B173"), { name: title, device: "Nothing Ear (3)", bands })
  assert.throws(() => parseProfile(tagged, "B190"), /autre modèle/)
})
test("QR import fails closed on truncated, oversized, invalid and multi-driver input", async () => {
  const encoded = profileBytes("Test", neutralBands(), "B173")
  for (const i of [1, 2, 97, 98, 101, encoded.length - 1])
    assert.throws(() => parseProfile(encoded.slice(0, i), "B173"))
  for (const bytes of [
    [1, 1, 65],
    [3, 48, ...new Uint8Array(48)],
    [4, 2, 3, 4],
  ])
    assert.throws(() => parseProfile(Uint8Array.of(...encoded, ...bytes), "B173"))
  for (const value of [Infinity, NaN, 9, -7]) {
    new DataView(encoded.buffer).setFloat32(2, value, true)
    assert.throws(() => parseProfile(encoded, "B173"))
  }
  await assert.rejects(importProfile(gzipSync(Buffer.alloc(100000)).toString("base64"), "B173"))
  await assert.rejects(importProfile("https://example.com", "B173"))
  assert.throws(() => profileBytes(" ", neutralBands(), "B173"))
  assert.throws(() => profileBytes("Test", neutralBands(), "B191"))
})
test("B192 preserves the main and precision curves, including the four frequency segments", async () => {
  const bands = neutralBands().slice(0, 5)
  bands[0].gain = -12
  const precision = [5625, 6875, 8125, 9375].map((frequency) => ({ frequency, quality: 2, gain: 0.5 }))
  const raw = profileBytes("Casque", bands, "B192", precision)
  assert.deepEqual([...raw.slice(62, 64)], [3, 48])
  assert.equal(new DataView(raw.buffer).getFloat32(68, true), 5625)
  const result = await importProfile(gzipSync(raw).toString("base64"), "B192")
  assert.deepEqual(result.precision, precision)
  assert.deepEqual(result.bands, bands)
  assert.deepEqual(
    gunzipSync(
      Buffer.from(await exportProfile("Casque", result.bands, "B192", result.precision), "base64"),
    ),
    Buffer.from(raw),
  )
  assert.throws(() => parseProfile(raw, "B173"))
  assert.throws(() => profileBytes("Casque", bands, "B192", precision.slice(0, 3)))
  new DataView(raw.buffer).setFloat32(68, 7800, true)
  assert.throws(() => parseProfile(raw, "B192"))
})
