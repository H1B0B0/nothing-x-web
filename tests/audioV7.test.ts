import assert from "node:assert/strict"
import test from "node:test"
import { devices, type Model } from "../src/device/models.ts"
import { decode, demo, queries, update } from "../src/device/settings.ts"

const read = (model: Model, command: number, ...bytes: number[]) =>
  decode({ command, id: 1, data: Uint8Array.from(bytes) }, {}, model)

test("only the relevant profiles request group, Auracast and Mimi status", () => {
  for (const id of Object.keys(devices) as Model[]) {
    const reads = queries(id)
    assert.equal(reads.includes(0xc045), id === "E494" || id === "E495")
    assert.equal(reads.includes(0xc06b), id === "B192")
    assert.equal(reads.includes(0xc023), id === "B155" || id === "B171")
  }
})

test("CMF speakers show group events and filter out the peer address", () => {
  for (const id of ["E494", "E495"] as const) {
    const stereo = read(id, 0x4045, 1, 1, 128 + 91, 10, 20, 30, 40, 50, 60)
    assert.deepEqual(stereo, { speakerGroup: { mode: "stereo", channel: "right", peerBattery: 91 } })
    assert.deepEqual(read(id, 0x6026, 1, 0, 255, 1, 2, 3, 4, 5, 6), {
      speakerGroup: { mode: "stereo", channel: "left" },
    })
    assert.deepEqual(read(id, 0xc045, 1, 1, 53), { speakerGroup: { mode: "stereo" } })
    assert.deepEqual(read(id, 0xe026, 0), { speakerGroup: { mode: "single" } })
    assert.deepEqual(read(id, 0xc045, 3), {})
    const party = read(id, 0xe026, 2)
    assert.deepEqual(party, { speakerGroup: { mode: "party" } })
    const ready = { ...demo(id), firmware: "1.0.1.99" }
    for (const state of [party, stereo])
      assert.throws(() => update(id, { ...ready, ...state }, { dual: true }))
    for (const change of [{ eq: 1 }, { speakerBoost: true }])
      assert.throws(() => update(id, { ...ready, ...party }, change), /mode fête/)
  }
  assert.deepEqual(read("B192", 0xe026, 2), {})
})

test("Auracast connectivity validates lengths without exposing identifiers", () => {
  assert.deepEqual(read("B192", 0x406b, 0), { auracast: false })
  assert.deepEqual(read("B192", 0xc06b, 1, 1, 2, 3, 4, 5, 6, 2, 65, 66), { auracast: true })
  for (const bytes of [[1], [1, 1, 2, 3, 4, 5, 6, 1], [2, 1, 2, 3, 4, 5, 6, 0]])
    assert.deepEqual(read("B192", 0xc06b, ...bytes), {})
  assert.deepEqual(read("B173", 0xc06b, 0), {})
})

test("Mimi intensity uses little-endian floats and requires an active existing profile", () => {
  for (const id of ["B155", "B171"] as const) {
    const current = read(id, 0x4023, 0, 0, 0, 63)
    assert.deepEqual(current, { mimiIntensity: 50 })
    const state = { ...current, soundProfile: 1 }
    const result = update(id, state, { mimiIntensity: 75 })
    assert.deepEqual(result.write, [0xf016, [0, 0, 64, 63]])
    assert.equal(result.read, 0xc023)
    for (let n = 0; n <= 100; n++) {
      const job = update(id, state, { mimiIntensity: n })
      assert.deepEqual(read(id, job.read, ...job.write[1]!), job.patch)
    }
    for (const n of [-1, 101, 12.5, NaN]) assert.throws(() => update(id, state, { mimiIntensity: n }))
    for (const bad of [[0], [0, 0, 192, 127], [0, 0, 128, 191], [0, 0, 0, 64]])
      assert.deepEqual(read(id, 0xc023, ...bad), {})
    for (const missing of [current, { soundProfile: 1 }, { ...current, soundProfile: 0 }])
      assert.throws(() => update(id, missing, { mimiIntensity: 80 }))
  }
  assert.throws(() => update("B173", { mimiIntensity: 50, soundProfile: 1 }, { mimiIntensity: 60 }))
})

test("CMF Clip Pro volume mode follows the firmware gate and rejects conflicting changes", () => {
  const ready = { ...demo("B189"), firmware: "1.0.1.84" }
  assert.equal(queries("B189").includes(0xc078), true)
  assert.deepEqual(read("B189", 0x4078, 1), { moreVolume: 1 })
  assert.deepEqual(read("B189", 0xc078, 2), {})
  assert.deepEqual(read("B189", 0xc078, 1, 0), {})
  assert.deepEqual(read("B173", 0xc078, 1), {})
  assert.deepEqual(update("B189", ready, { moreVolume: 1 }).write, [0xf07e, [1]])
  for (const conflict of [
    { firmware: "1.0.1.83" },
    { bass: { enabled: true, level: 1 } },
    { endurance: 1 },
    { spatial: 1 },
    { eq: 6 },
  ])
    assert.throws(() => update("B189", { ...ready, ...conflict }, { moreVolume: 1 }))
  assert.throws(() => update("B189", { ...ready, firmware: undefined }, { moreVolume: 1 }))
  const active = { ...ready, moreVolume: 1 }
  for (const change of [
    { eq: 1 },
    { bass: { enabled: true, level: 1 } },
    { endurance: 1 },
    { spatial: 1 },
  ])
    assert.throws(() => update("B189", active, change))
  assert.deepEqual(update("B189", active, { moreVolume: 0 }).write, [0xf07e, [0]])
})

test("Ear (open) adaptive volume is restricted to the single advertised firmware branch", () => {
  const frame = { command: 0x4061, id: 0, data: Uint8Array.of(1) }
  const firmware = "1.0.1.27"
  assert.equal(queries("B174", firmware).includes(0xc061), true)
  assert.deepEqual(decode(frame, { firmware }, "B174"), { adapterVolume: 1 })
  for (const value of [0, 1]) {
    const job = update("B174", { adapterVolume: 1 - value, firmware }, { adapterVolume: value })
    assert.deepEqual(job.write, [0xf063, [value]])
    assert.equal(job.read, 0xc061)
  }
  for (const v of [undefined, "unknown", "1.0.1.26", "1.0.1.28", "1.0.2.27"]) {
    assert.equal(queries("B174", v).includes(0xc061), false)
    assert.deepEqual(decode(frame, { firmware: v }, "B174"), {})
    assert.throws(() => update("B174", { adapterVolume: 0, firmware: v }, { adapterVolume: 1 }))
  }
  for (const bytes of [[0, 1], [2], []])
    assert.deepEqual(decode({ ...frame, data: Uint8Array.from(bytes) }, { firmware }, "B174"), {})
  assert.deepEqual(decode(frame, { firmware }, "B173"), {})
  assert.throws(() => update("B174", { firmware }, { adapterVolume: 1 }))
})
