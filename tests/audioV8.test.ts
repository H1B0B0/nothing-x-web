import assert from "node:assert/strict"
import test from "node:test"
import { nightDelays } from "../src/device/audioOptions.ts"
import { devices, profile, type Model } from "../src/device/models.ts"
import { decode, demo, update } from "../src/device/settings.ts"

const read = (model: Model, command: number, ...payload: number[]) =>
  decode({ command, id: 1, data: Uint8Array.from(payload) }, {}, model)

test("Dirac only consumes its own EQ reports and matches the observed format", () => {
  for (const id of Object.keys(devices) as Model[]) {
    const p = profile(id)
    if (p.eqRead !== 0xc050) {
      assert.deepEqual(read(id, 0x4050, 1), {})
      continue
    }
    assert.deepEqual(read(id, 0x401f, 0), {})
    assert.deepEqual(read(id, 0x4050, 255), {})
    assert.deepEqual(read(id, 0x4050, 1, 1), {})
    assert.deepEqual(read(id, 0x4050, 1, 0, 0), {})
    for (const eq of p.presetIds) {
      for (const bytes of [[eq], [eq, 0]]) {
        const reported = read(id, 0x4050, ...bytes)
        assert.deepEqual(reported, { eq, diracBytes: bytes.length })
        const job = update(id, { ...demo(id), ...reported }, { eq })
        assert.deepEqual(job.write, [0xf01d, bytes])
        assert.equal(job.read, 0xc050)
      }
    }
  }
})

test("CMF speakers support virtual audio and five levels without changing conflicting settings", () => {
  for (const id of ["E494", "E495"] as const) {
    const ready = demo(id)
    const on = update(id, ready, { spatial: 1 })
    assert.deepEqual(on.write, [0xf052, [1, 0]])
    assert.equal(on.read, 0xc04f)
    assert.deepEqual(read(id, 0x404f, 1, 0), on.patch)
    for (const payload of [[1, 1], [1, 0, 1], [2, 0], [255]])
      assert.deepEqual(read(id, 0x404f, ...payload), {})
    for (const conflict of [
      { speakerGroup: { mode: "party" as const } },
      { eq: 3 },
      { eq: undefined },
      { speakerBass: { enabled: true, strength: 2 } },
      { speakerBass: undefined },
    ]) {
      assert.throws(() => update(id, { ...ready, ...conflict }, { spatial: 1 }))
      assert.throws(() => update(id, { ...ready, ...conflict }, { night: 1 }))
    }
    assert.throws(() => update(id, { ...ready, night: 1 }, { spatial: 1 }))
    const active = { ...ready, ...read(id, 0x404e, 1, 6) }
    for (const level of [1, 2, 3, 4, 5]) {
      const job = update(id, active, { speakerLevel: level })
      assert.deepEqual(job.write, [0xf051, [1, level * 2]])
      assert.deepEqual(job.patch, read(id, 0x404e, 1, level * 2))
    }
    for (const level of [0, 6, NaN, 1.5])
      assert.throws(() => update(id, active, { speakerLevel: level }))
    for (const conflict of [
      { speakerGroup: { mode: "party" as const } },
      { spatial: 1 },
      { night: 1 },
      { speakerBass: { enabled: true, strength: 0 } },
      { speakerBass: { enabled: false, strength: 4 } },
    ]) {
      assert.throws(() => update(id, { ...active, ...conflict }, { speakerLevel: 2 }))
    }
  }
  assert.throws(() => update("B173", demo("B173"), { speakerLevel: 1 }))
})

test("night timers only edit a confirmed active mode and serialize LE minutes through twelve hours", () => {
  assert.deepEqual(nightDelays, [0, 30, 60, 120, 180, 240, 300, 360, 420, 480, 540, 600, 660, 720])
  for (const id of ["E494", "E495"] as const) {
    const state = { ...demo(id), night: 1, nightMinutes: 60 }
    for (const minutes of nightDelays) {
      const job = update(id, state, { nightDelay: minutes })
      assert.deepEqual(job.write, [0xf076, [1, minutes % 256, Math.floor(minutes / 256)]])
      assert.equal(job.read, 0xc072)
      assert.deepEqual(read(id, 0x4072, ...job.write[1]!), job.patch)
    }
    for (const minutes of [721, 1440, -1, 1, 45, NaN])
      assert.throws(() => update(id, state, { nightDelay: minutes }))
    for (const conflict of [
      { night: 0 },
      { nightMinutes: null },
      { nightMinutes: 721 },
      { spatial: 1 },
      { eq: 2 },
      { speakerBass: { enabled: true, strength: 8 } },
    ])
      assert.throws(() => update(id, { ...state, ...conflict }, { nightDelay: 60 }))
    assert.throws(() => update(id, { ...state, night: 0, nightMinutes: 721 }, { night: 1 }))
  }
})

test("standby and automatic power off both support three hours while preserving the original selector", () => {
  for (const id of ["B175", "B186"] as const)
    for (const selector of [0, 1]) {
      const state = read(id, 0x4011, selector, 30, 0)
      const job = update(id, state, { standbyDelay: 180 })
      assert.deepEqual(job.write, [0xf00b, [selector, 180, 0]])
      assert.deepEqual(job.patch, read(id, 0x4011, selector, 180, 0))
      assert.deepEqual(update(id, job.patch, { standbyDelay: 240 }).write, [0xf00b, [selector, 240, 0]])
    }
})

test("Clip Pro prevents incompatible leakage, volume and spatial combinations", () => {
  const state = demo("B189")
  for (const leakage of [1, 2]) {
    assert.throws(() => update("B189", { ...state, leakage }, { moreVolume: 1 }))
    assert.throws(() => update("B189", { ...state, moreVolume: 1 }, { leakage }))
  }
  assert.throws(() => update("B189", { ...state, leakage: 2 }, { spatial: 1 }))
  assert.throws(() => update("B189", { ...state, spatial: 1 }, { leakage: 2 }))
  assert.doesNotThrow(() => update("B189", { ...state, spatial: 1, leakage: 2 }, { leakage: 0 }))
})

test("only Headphone (1) Pro accepts Audiodo spatial scenes and guards spatial writes", () => {
  for (const id of Object.keys(devices) as Model[]) {
    if (id !== "B192") assert.deepEqual(read(id, 0x6029, 2, 4), {})
  }
  for (const bytes of [[], [1], [1, 0], [3, 1], [1, 6], [0, 6], [1, 1, 1]])
    assert.deepEqual(read("B192", 0x6029, ...bytes), {})
  for (const spatial of [1, 2])
    for (const audiodoScene of [1, 2, 3, 4, 5])
      assert.deepEqual(read("B192", 0x6029, spatial, audiodoScene), { spatial, audiodoScene })
  const base = demo("B192")
  assert.deepEqual(update("B192", base, { spatial: 1 }).write, [0xf052, [1, 0]])
  assert.deepEqual(update("B192", base, { spatial: 2 }).write, [0xf052, [1, 1]])
  const active = { ...base, ...read("B192", 0x6029, 2, 4) }
  assert.deepEqual(update("B192", active, { spatial: 0 }).write, [0xf052, [0, 0]])
  assert.throws(() => update("B192", active, { detail: 1 }))
  assert.throws(() => update("B192", active, { advanced: 1 }))
  assert.throws(() => update("B192", { ...base, advanced: 1 }, { spatial: 1 }))
  assert.throws(() => update("B192", { ...base, detail: 1 }, { spatial: 1 }))
  for (const [command, ...bytes] of [
    [0x6029, 0, 0],
    [0x404f, 1, 0],
    [0x601c, 1],
    [0x4068, 1],
  ]) {
    const patch = decode({ command, id: 0, data: Uint8Array.from(bytes) }, active, "B192")
    assert.equal({ ...active, ...patch }.audiodoScene, undefined)
  }
})

test("Flat EQ is a physical switch that disables processing and transparency while keeping ANC", () => {
  const state = { ...demo("B192"), ...read("B192", 0x601c, 1) }
  assert.equal(state.studio, 1)
  for (const change of [
    { eq: 1 },
    { detail: 1 },
    { soundProfile: 1 },
    { spatial: 1 },
    { advanced: 1 },
    { precision: 1 },
    { anc: 7 },
  ])
    assert.throws(() => update("B192", state, change))
  for (const anc of [1, 2, 3, 4, 5])
    assert.deepEqual(update("B192", state, { anc }).write, [0xf00f, [1, anc, 0]])
  assert.deepEqual(read("B173", 0x601c, 1), {})
})
