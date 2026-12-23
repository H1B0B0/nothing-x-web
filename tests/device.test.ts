import test from "node:test"
import assert from "node:assert/strict"
import { encode, Decoder } from "../src/device/protocol.ts"
import { decode, demo, queries, update } from "../src/device/settings.ts"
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
  const previous = { anc: 5 }
  assert.deepEqual({ ...previous, ...decode(frame(0x6003, 2, 2, 0), previous) }, { anc: 5, lastAnc: 2 })
  assert.deepEqual(decode(frame(0x401e, 1, 254, 0), {}), { anc: 7 })
  assert.deepEqual(decode(frame(0x401e, 1, 1, 0, 2, 3, 0), {}), { anc: 1, lastAnc: 3 })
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

test("Bass Boost reads and writes the model's actual scale independently of the EQ preset", () => {
  const full = ["B162", "B164", "B168", "B170", "B171", "B172", "B173", "B179", "B184", "B185"]
  const short = ["B193", "B186", "B189", "B195", "B197"]
  for (const id of Object.keys(devices) as Model[]) {
    const steps = full.includes(id) ? [2, 4, 6, 8, 10] : short.includes(id) ? [5, 10] : []
    const speaker = id === "E494" || id === "E495"
    assert.equal(queries(id).includes(0xc04e), steps.length > 0 || speaker)
    const change = { bass: { enabled: true, level: 1 } }
    assert.throws(() => update(id, {}, change))
    if (!steps.length) {
      assert.throws(() => update(id, { bass: change.bass }, change))
      assert.deepEqual(
        decode(frame(0x404e, 1, 10), {}, id),
        speaker ? { speakerBass: { enabled: true, strength: 10 } } : {},
      )
      continue
    }
    const state = demo(id)
    assert.deepEqual(decode(frame(0x404e, 0, 0), {}, id), { bass: { enabled: false, level: 0 } })
    for (const [i, value] of steps.entries()) {
      const wanted = { bass: { enabled: true, level: i + 1 } }
      assert.deepEqual(decode(frame(0x404e, 1, value), {}, id), wanted)
      assert.deepEqual(update(id, state, wanted), {
        write: [0xf051, [1, value]],
        read: 0xc04e,
        patch: wanted,
      })
      const off = update(id, state, { bass: { enabled: false, level: i + 1 } })
      assert.deepEqual(off.write, [0xf051, [0, steps.length === 2 ? 0 : value]])
    }
    for (const level of [-1, 0, 1.5, steps.length + 1, NaN]) {
      assert.throws(() => update(id, state, { bass: { enabled: true, level } }))
    }
    for (const payload of [[1], [1, 11], [1, 3], [2, 10]]) {
      assert.deepEqual(decode(frame(0x404e, ...payload), {}, id), {})
    }
  }
})

test("Bass Boost respects spatial audio and long battery life mode conflicts", () => {
  const bass = { enabled: true, level: 1 }
  for (const [id, command] of [
    ["B170", 0xc04f],
    ["B189", 0xc067],
  ] as const) {
    assert.ok(queries(id).includes(command))
    assert.throws(() => update(id, { bass }, { bass }))
    const conflict = decode(frame(command, 1), {}, id)
    assert.throws(() => update(id, { bass, ...conflict }, { bass }))
    assert.doesNotThrow(() => update(id, { bass, ...conflict }, { bass: { ...bass, enabled: false } }))
    assert.doesNotThrow(() => update(id, { bass, ...decode(frame(command, 0), {}, id) }, { bass }))
  }
})

test("dirac and standard mode masks keep sparse preset IDs distinct", () => {
  for (const [model, eq] of [
    ["B185", 7],
    ["B193", 8],
    ["B192", 7],
  ] as const) {
    assert.equal(update(model, demo(model), { eq }).write[1]?.[0], eq)
  }
  for (const [model, eq] of [
    ["B185", 0],
    ["B175", 0],
    ["B193", 7],
    ["B192", 6],
    ["B172", 7],
  ] as const) {
    assert.throws(() => update(model, demo(model), { eq }))
  }
})
test("speaker EQ and boost require reported modes and preserve strength", () => {
  for (const id of ["E494", "E495"] as const) {
    const s = { eq: 1, night: 0, spatial: 0, speakerBass: { enabled: false, strength: 7 } }
    assert.deepEqual(update(id, s, { speakerBoost: true }).write, [0xf051, [1, 7]])
    assert.deepEqual(update(id, s, { eq: 5 }).write, [0xf010, [5, 0]])
    for (const disabled of [
      { spatial: 1 },
      { night: 1 },
      { spatial: undefined },
      { night: undefined },
    ]) {
      assert.throws(() => update(id, { ...s, ...disabled }, { speakerBoost: true }))
      assert.throws(() => update(id, { ...s, ...disabled }, { eq: 5 }))
    }
    assert.throws(() =>
      update(id, { ...s, speakerBass: { enabled: false, strength: 0 } }, { speakerBoost: true }),
    )
    assert.deepEqual(decode(frame(0x404e, 1, 11), {}, id), {})
    assert.deepEqual(decode(frame(0x404e, 1), {}, id), {})
  }
})

test("finding refuses disabled products, charging, empty batteries and malformed ring reports", async () => {
  const { available, ringState } = await import("../src/device/finder.ts")
  assert.equal(available("B173", demo("B173"), 2), true)
  for (const id of ["B191", "E494", "E495"] as const) assert.equal(available(id, demo(id), 2), false)
  for (const v of [
    { percent: 0, charging: false },
    { percent: 20, charging: true },
  ]) {
    assert.equal(available("B173", { battery: { 2: v } }, 2), false)
  }
  for (const data of [[2, 2, 1], [1, 3, 1], [2, 2, 1, 2, 0], [1, 2, 2], [0]])
    assert.equal(ringState(Uint8Array.from(data), 2), undefined)
})
