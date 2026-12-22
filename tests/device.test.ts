import test from "node:test"
import assert from "node:assert/strict"
import { encode, Decoder } from "../src/device/protocol.ts"
import { decode, demo, queries, update } from "../src/device/settings.ts"
import { candidate, createProbe, matchingPair } from "../src/talk/events.ts"
import { devices, type Model } from "../src/device/models.ts"

const frame = (command: number, ...payload: number[]) => ({
  command,
  data: Uint8Array.from(payload),
  id: 1,
})
test("battery request matches wire bytes including CRC", () => {
  assert.deepEqual([...encode(1, [0xc007])], [85, 96, 1, 7, 192, 0, 0, 1, 172, 223])
})
test("split, concatenated and damaged frames resynchronize", () => {
  const valid = encode(1, [0x4007, [1, 4, 50]])
  for (let i = 0; i < valid.length; i++) {
    const decoder = new Decoder()
    const bad = valid.slice()
    bad[10] ^= 1
    assert.deepEqual(
      decoder.push(Uint8Array.of(0, 2, 85, 96, 1, 0, 0, 255, 255, 3, ...bad, ...valid.slice(0, i))),
      [],
    )
    assert.deepEqual(decoder.push(Uint8Array.of(...valid.slice(i), ...valid)), [
      frame(0x4007, 1, 4, 50),
      frame(0x4007, 1, 4, 50),
    ])
  }
})
test("push without the CRC flag and unknown charge", () => {
  const [event] = new Decoder().push(Uint8Array.of(85, 64, 1, 1, 96, 7, 0, 1, 3, 2, 202, 3, 127, 4, 63))
  assert.deepEqual(decode(event, {}), {
    battery: { 2: { percent: 74, charging: true }, 4: { percent: 63, charging: false } },
  })
  assert.deepEqual(decode(frame(0x4007, 1, 2), {}), {})
  assert.deepEqual(decode(frame(0x4018, 2, 2, 1, 3, 1), {}), {})
})
test("partial ANC pushes cannot switch off-state back on", () => {
  assert.deepEqual(decode(frame(0x6003, 2, 2, 0), { anc: 5 }), { anc: 5 })
  assert.deepEqual(decode(frame(0x401e, 1, 254, 0), {}), { anc: 7 })
  assert.deepEqual(decode(frame(0x401e, 1, 1, 0, 2, 3, 0), {}), { anc: 3 })
})
test("profile-specific settings are unavailable until read", () => {
  for (const id of Object.keys(devices) as Model[]) {
    assert.throws(() => update(id, {}, { eq: 1 }))
    assert.throws(() => update(id, demo(id), { eq: 255 }))
    assert.equal(queries(id).includes(0xc060), id === "B173")
    assert.equal(queries(id).includes(0xc017), id === "B181")
  }
  assert.deepEqual(update("B173", demo("B173"), { eq: 3 }).write, [0xf010, [3, 0]])
  assert.deepEqual(update("B172", demo("B172"), { eq: 3 }).write, [0xf01d, [3, 0]])
  assert.throws(() => update("B181", demo("B181"), { anc: 4 }))
  assert.throws(() => update("B173", { mic: false, walkie: false }, { walkie: true }))
  assert.deepEqual(update("B173", demo("B173"), { walkie: true }).write, [0xf061, [1]])
})
test("case gestures use device 4 and require a recognized action", () => {
  const gesture = { side: 4, common: 1, type: 7, action: 11 }
  assert.deepEqual(update("B173", demo("B173"), { gesture }).write, [0xf003, [1, 4, 1, 7, 11]])
  assert.throws(() => update("B155", demo("B155"), { gesture }))
  assert.throws(() => update("B173", demo("B173"), { gesture: { ...gesture, action: 255 } }))
})
test("TALK calibration rejects known pushes, long data, replies and inconsistent samples", () => {
  for (const code of [0x6001, 0x6002, 0x6003, 0x4007, 0x4060, 0xe01c, 0x705f])
    assert.equal(candidate(frame(code, 1)), undefined)
  assert.equal(candidate(frame(0x60ab, 1, 2, 3, 4, 5)), undefined)
  const a = candidate(frame(0x60ab, 1))!,
    b = candidate(frame(0x60ab, 0))!
  assert.deepEqual(matchingPair([a, b, a, b]), { down: a, up: b })
  assert.equal(matchingPair([a, a, a, a]), undefined)
  assert.equal(matchingPair([a, b, b, a]), undefined)
})

test("TALK diagnostics label repeated events without exposing payloads", () => {
  const probe = createProbe()
  for (const value of [42, 43, 42]) probe.add(frame(0x60ab, value, 99, 123, 123))
  assert.equal(probe.responded, false)
  probe.add(frame(0x4042, ...new TextEncoder().encode("secret")))
  assert.equal(probe.responded, true)
  const report = probe.summary()
  assert.deepEqual(report.match(/#\d+/g), ["#1", "#2", "#1"])
  assert.doesNotMatch(report, /secret|42,99,123,123|2a 63 7b 7b/)
  for (let i = 0; i < 100; i++) probe.add(frame(0x6003, 2, i))
  assert.equal(probe.count, 104)
  assert.equal(probe.summary().split("\n").length, 51)
})
