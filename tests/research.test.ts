import assert from "node:assert/strict"
import test from "node:test"
import { existsSync } from "node:fs"
import { audioOptions } from "../src/device/audioOptions.ts"
import {
  neutralBands,
  encodeBands,
  decodeBands,
  readSimple,
  demoSimple,
  simplePacket,
} from "../src/device/bands.ts"
import { demo, decode, update, queries } from "../src/device/settings.ts"
import { profile, devices, type Model } from "../src/device/models.ts"
import { batteryLevel, identifyWatch, watchModels } from "../src/device/watchModels.ts"
import { hardware, reportedProduct } from "../src/device/variants.ts"
import { thumbnail } from "../src/device/images.ts"
const frame = (command: number, ...payload: number[]) => ({
  id: 1,
  command,
  data: Uint8Array.from(payload),
})
const models = Object.keys(devices) as Model[]

test("CMF watch identification handles advertised BLE suffixes and checks the reported model first", () => {
  for (const [name, id] of [
    ["CMF_WATCH_PRO_2_A9G7", "D398"],
    ["CMF Watch Pro 2-4T23", "D398"],
    ["Watch-Pro-ZX72", "D395"],
    ["CMF Watch 3 Pro W2F9", "D399"],
    ["cmf by nothing watch pro 2 (ABCD)", "D398"],
  ])
    assert.equal(identifyWatch(name, "").model?.id, id)
  assert.equal(identifyWatch("CMF Watch Pro 2", "D395").model?.id, "D395")
  assert.equal(identifyWatch("CMF Watch Pro 20", "").model, undefined)
  assert.equal(identifyWatch("Watch Pro 2 Ultra", "").model, undefined)
  assert.equal(identifyWatch("Autre montre", "").model, undefined)
})

test("the product and finish catalogue resolves to local files", () => {
  for (const id of models) assert.ok(existsSync("public" + thumbnail(id)), id)
  for (const m of watchModels) {
    assert.equal(identifyWatch(m.name + "-AA01", "").model, m)
    assert.equal(identifyWatch("", m.id).model, m)
    assert.ok(existsSync("public" + m.image))
    for (const [suffix, finish] of Object.entries(m.finishes)) {
      const product = identifyWatch("", m.code + suffix)
      assert.equal(product.color, finish)
      assert.ok(existsSync("public" + product.image))
    }
  }
  assert.equal(identifyWatch("CMF Watch Pro 2", "34F7285116").image, "/variants/D398-blue.webp")
  assert.equal(identifyWatch("CMF Watch Pro 4", "").model, undefined)
  assert.equal(identifyWatch("", "335BBD6202").color, undefined)
  for (const [bytes, level] of [
    [[0], 0],
    [[100], 100],
    [[101], undefined],
    [[255], undefined],
    [[2, 50], undefined],
    [[], undefined],
  ] as const)
    assert.equal(batteryLevel(new DataView(Uint8Array.from(bytes).buffer)), level)
})

test("identity uses little-endian IDs and keeps ambiguous finishes separate from revision certainty", () => {
  assert.deepEqual(decode(frame(0x401c, 0xfd, 0xeb, 0xc1), {}), { reportedModel: "C1EBFD" })
  assert.deepEqual(decode(frame(0x400d, 0x41, 0x20, 0x20), {}), { features: 0x202041 })
  assert.deepEqual(decode(frame(0x400c, 1, 1), {}), {})
  assert.equal(hardware("B186", "97EF75"), "B186 / B198")
  assert.equal(reportedProduct("B186", "B198", 8)?.sku, "97EF75")
  assert.equal(reportedProduct("B173", "C1EBFD", 1)?.color, "Blanc")
  assert.equal(reportedProduct("B171", "C1EBFD", 1), null)
  assert.equal(reportedProduct("B173", "B201", 2)?.sku, "77FDD8")
})

test("all option choices decode and only writable options with a prior read can change", () => {
  for (const model of models) {
    const state = demo(model)
    for (const o of audioOptions(model)) {
      assert.ok(queries(model).includes(o.read))
      assert.throws(() => update(model, {}, { [o.key]: 0 }))
      assert.throws(() => update(model, state, { [o.key]: o.choices.length }))
      assert.deepEqual(decode(frame(o.read, 254), {}, model), {})
      for (const [index, c] of o.choices.entries()) {
        const change = { [o.key]: index }
        assert.deepEqual(
          decode(frame(o.read & 0x7fff, ...c.data), {}, model),
          o.key === "night" ? { ...change, nightMinutes: null } : change,
          model + " " + o.key,
        )
        if (!o.write) {
          assert.throws(() => update(model, state, change))
          continue
        }
        assert.deepEqual(update(model, state, change).write, [
          o.write,
          o.key === "advanced" ? [index, 0] : o.key === "night" ? [index, 0, 0] : c.data,
        ])
      }
    }
  }
  assert.deepEqual(queries("B191"), [0xc007, 0xc042])
  assert.throws(() => update("B191", demo("B191"), { eq: 1 }))
  assert.throws(() => update("B173", { ...demo("B173"), mic: false }, { voice: 1 }))
  assert.throws(() => update("B173", { ...demo("B173"), advanced: 1 }, { spatial: 1 }))
  assert.throws(() => update("B189", { ...demo("B189"), codec: 1 }, { endurance: 1 }))
  assert.throws(() => update("B192", { ...demo("B192"), studio: 1 }, { eq: 2 }))
})

test("EQ parsers reject bad floats, lengths and filter types, and preserve the device frequencies", () => {
  const bands = neutralBands()
  bands[1].gain = 4
  const packet = encodeBands(bands)
  assert.equal(new DataView(packet.buffer).getFloat32(2, true), -4)
  assert.deepEqual(decodeBands(packet), bands)
  assert.equal(decodeBands(packet.slice(1)), undefined)
  packet[6] = 0
  assert.equal(decodeBands(packet), undefined)
  bands[3].quality = NaN
  assert.throws(() => encodeBands(bands))
  const { filters } = demoSimple()!
  const gains = [-4, 2, 1]
  const next = simplePacket(filters, gains)
  assert.equal(next.byteLength, 44)
  const legacy = new Uint8Array(53)
  legacy.set(next)
  assert.deepEqual(readSimple(legacy)?.gains, gains)
  legacy[51] = 1
  assert.equal(readSimple(legacy), undefined)
  assert.deepEqual(readSimple(next)?.gains, gains)
  for (const i of [0, 13, 26])
    assert.deepEqual([...next.slice(10 + i, 18 + i)], filters.slice(5 + i, 13 + i))
  new DataView(next.buffer).setFloat32(6, NaN, true)
  assert.equal(readSimple(next), undefined)
  assert.throws(() => simplePacket(filters, [7, 0, 0]))
})

test("gestures are bound to physical button and device, fit results require a pending test", () => {
  for (const model of models) {
    for (const { side, button, slots } of profile(model).controls) {
      for (const [type, ops] of Object.entries(slots))
        for (const action of ops) {
          const gesture = { side, common: button, type: +type, action }
          assert.deepEqual(update(model, demo(model), { gesture }).write, [
            0xf003,
            [1, side, button, +type, action],
          ])
          assert.throws(() => update(model, {}, { gesture }))
        }
    }
  }
  assert.deepEqual(decode(frame(0xe00d, 0, 1), {}, "B173"), {})
  assert.deepEqual(decode(frame(0xe00d, 0, 1), { fit: "running" }, "B173"), { fit: [0, 1] })
  assert.deepEqual(decode(frame(0xe00d, 0, 3), { fit: "running" }, "B173"), {})
  assert.deepEqual(decode(frame(0xe00d, 0, 1), { fit: "running" }, "E494"), {})
})

test("Headphone Pro validates main and precision EQ layouts and writes coupled curves", () => {
  const main = encodeBands(neutralBands()).slice(0, 19)
  main[1] = 1
  const top = main.slice()
  new DataView(top.buffer).setFloat32(11, 8000, true)
  const expected = { gain: 0, frequency: 8000, quality: 1 }
  assert.deepEqual(decode(frame(0x406d, ...top), { precision: 1 }, "B192"), {
    precisionBands: [expected],
  })
  // Real B192 precision reports can carry non-zero profile indices, padding, empty counts or shelf types.
  const padded = new Uint8Array(58)
  padded.set(top)
  padded[0] = 2
  padded[6] = 2
  assert.deepEqual(decode(frame(0x406d, ...padded), { precision: 1 }, "B192"), {
    precisionBands: [expected],
  })
  assert.deepEqual(decode(frame(0x406d, 0, 0), { precision: 1 }, "B192"), { precisionBands: [] })
  assert.deepEqual(decode(frame(0x406d, 1, 0, 0, 0, 0, 0, 0, 0), { precision: 1 }, "B192"), {
    precisionBands: [],
  })
  padded[6] = 3
  assert.deepEqual(decode(frame(0x406d, ...padded), { precision: 1 }, "B192"), {})
  assert.deepEqual(decode(frame(0x404d, ...main), { advanced: 1 }, "B192"), {
    bands: [neutralBands()[0]],
  })
  assert.deepEqual(decode(frame(0x406d, ...main), { precision: 1 }, "B192"), {})
  assert.deepEqual(decode(frame(0x406d, ...top), { precision: 1 }, "B173"), {})
  assert.deepEqual(decode(frame(0x406d, ...top), { precision: 0 }, "B192"), {})
  // Fixed 8-band writes remain blocked on B192; coupled flexEq writes share totalGain.
  assert.throws(() => update("B192", { advanced: 1, bands: neutralBands() }, { bands: neutralBands() }))
  // Hardware keeps precision=1 while advanced=0; standard EQ and detail enhancement stay unlocked.
  assert.deepEqual(update("B192", { ...demo("B192"), precision: 1 }, { eq: 2 }).write, [0xf010, [2, 0]])
  assert.deepEqual(update("B192", { ...demo("B192"), precision: 1 }, { detail: 2 }).write, [
    0xf069,
    [1, 1],
  ])
  assert.throws(() => update("B192", { ...demo("B192"), advanced: 1 }, { eq: 2 }))
  assert.throws(() => update("B192", { ...demo("B192"), advanced: 1 }, { detail: 2 }))

  const active = { ...demo("B192"), advanced: 1, precision: 1, firmware: "1.0.1.50" }
  const flex = update("B192", active, {
    flexEq: {
      bands: [{ gain: 4.5, frequency: 250, quality: 1 }],
      precision: [{ gain: 6.75, frequency: 8000, quality: 1.5 }],
    },
  })
  assert.equal(flex.write[0], 0xf050)
  assert.equal(flex.read, 0xc04d)
  assert.equal(flex.extra?.write[0], 0xf06d)
  assert.equal(flex.extra?.read, 0xc06d)
  const mainGain = new DataView(Uint8Array.from(flex.write[1]!).buffer).getFloat32(2, true)
  const midGain = new DataView(Uint8Array.from(flex.extra!.write[1]!).buffer).getFloat32(2, true)
  assert.equal(mainGain, -6)
  assert.equal(midGain, -6)

  const legacy = update(
    "B192",
    { ...active, firmware: "1.0.1.40" },
    {
      flexEq: {
        bands: [{ gain: 8, frequency: 250, quality: 1 }],
        precision: [{ gain: 2, frequency: 8000, quality: 1 }],
      },
    },
  )
  assert.equal(new DataView(Uint8Array.from(legacy.write[1]!).buffer).getFloat32(2, true), -2)
  assert.equal(new DataView(Uint8Array.from(legacy.extra!.write[1]!).buffer).getFloat32(2, true), -2)

  const mainOnly = update(
    "B192",
    { ...active, precision: 0 },
    {
      flexEq: {
        bands: [{ gain: 3, frequency: 250, quality: 1 }],
        precision: [{ gain: 5, frequency: 8000, quality: 1 }],
      },
    },
  )
  assert.equal(mainOnly.extra, undefined)
  assert.equal(new DataView(Uint8Array.from(mainOnly.write[1]!).buffer).getFloat32(2, true), -3)
})

test("night mode and speaker spatial state guard EQ writes, Ear (3a) selects LDAC after a read", () => {
  for (const id of ["E494", "E495"] as const) {
    assert.deepEqual(decode(frame(0x4072, 1, 30, 0), {}, id), { night: 1, nightMinutes: 30 })
    assert.deepEqual(decode(frame(0x4072, 1, 30), {}, id), {})
    assert.throws(() => update(id, { ...demo(id), night: 1 }, { eq: 1 }))
    assert.throws(() => update(id, { ...demo(id), spatial: 1 }, { eq: 1 }))
  }
  assert.deepEqual(update("B190", { codec: 0 }, { codec: 1 }).write, [0xf01c, [2]])
  assert.throws(() => update("B190", {}, { codec: 1 }))
})

test("Ear (stick) only unlocks reduction and off after both version and mode reports", () => {
  const reply = (v: string) => decode(frame(0x4042, ...new TextEncoder().encode(v)), {}, "B157")
  const on = frame(0x401e, 1, 1, 0)
  for (const v of ["", "1.0.1.99", "1.0.3.2", "1.0.2.", "1.0.2.1?", "1.0.2a.9"]) {
    const state = reply(v)
    assert.equal(profile("B157", state.firmware).anc, false)
    assert.deepEqual(decode(on, state, "B157"), {})
    assert.throws(() => update("B157", { ...state, anc: 5 }, { anc: 1 }))
  }
  const state = reply("1.0.2.30\0")
  assert.equal(profile("B157", state.firmware).anc, true)
  assert.equal(profile("B157", state.firmware).passThrough, false)
  assert.throws(() => update("B157", state, { anc: 1 }))
  assert.deepEqual(decode(frame(0x401e, 1, 7, 0), state, "B157"), {})
  const ready = { ...state, ...decode(on, state, "B157") }
  for (const anc of [2, 3, 4, 7]) assert.throws(() => update("B157", ready, { anc }))
  assert.deepEqual(update("B157", ready, { anc: 5 }).write, [0xf00f, [1, 5, 0]])
})

test("a saved noise level never overrides or confirms the current ANC mode", () => {
  const read = (...data: number[]) => decode(frame(0x401e, ...data), { anc: 1 }, "B173")
  assert.deepEqual(read(1, 4, 0, 2, 1, 0), { anc: 4, lastAnc: 1 })
  assert.deepEqual(read(2, 1, 0, 1, 254, 0), { anc: 7, lastAnc: 1 })
  assert.deepEqual(read(2, 2, 0), { lastAnc: 2 })
  assert.deepEqual(read(1, 4), {})
  assert.deepEqual(read(1, 99, 0), {})
})

test("version gates protect EQ, hearing profiles and speaker multipoint at Android boundaries", () => {
  for (const [model, command, key, min] of [
    ["B155", 0xc04c, "advanced", 95],
    ["B157", 0xc04c, "advanced", 80],
    ["B170", 0xc05a, "soundProfile", 75],
    ["E494", 0xc027, "dual", 49],
    ["E495", 0xc027, "dual", 41],
  ] as const) {
    const old = "3.1.1." + (min - 1),
      current = "3.1.1." + min
    const newer = decode(frame(command, 1), { firmware: current }, model)
    assert.equal(newer[key], key === "dual" ? true : 1)
    assert.deepEqual(decode(frame(command, 1), { firmware: old }, model), {})
    const reset = decode(frame(0xc042, ...new TextEncoder().encode(old)), newer, model)
    assert.equal({ ...newer, ...reset }[key], undefined)
    assert.throws(() =>
      update(model, { ...demo(model), firmware: old }, { [key]: key === "dual" ? true : 1 }),
    )
  }
})
test("case media and call gestures remain independent, including disabled actions", () => {
  for (const model of ["B172", "B189"] as const) {
    const state = demo(model)
    const gesture = { side: 4, common: 9, type: 2, action: 25 }
    const result = update(model, state, { gesture })
    assert.deepEqual(result.write, [0xf003, [1, 4, 9, 2, 25]])
    assert.equal(
      result.patch.gestures?.find((g) => g.side === 4 && g.common === 1 && g.type === 2)?.action,
      2,
    )
    assert.throws(() => update(model, state, { gesture: { ...gesture, common: 1 } }))
    assert.throws(() => update(model, state, { gesture: { ...gesture, action: 8 } }))
  }
})

test("speaker night mode preserves the reported LE timer and requires compatible modes", () => {
  for (const id of ["E494", "E495"] as const) {
    const ready = { ...demo(id), ...decode(frame(0x4072, 0, 44, 1), {}, id) }
    assert.deepEqual(update(id, ready, { night: 1 }).write, [0xf076, [1, 44, 1]])
    assert.deepEqual(update(id, { ...ready, night: 1 }, { night: 0 }).write, [0xf076, [0, 0, 0]])
    for (const incompatible of [
      { nightMinutes: null },
      { nightMinutes: 65535 },
      { spatial: 1 },
      { speakerBass: { enabled: true, strength: 5 } },
      { speakerBass: undefined },
    ])
      assert.throws(() => update(id, { ...ready, ...incompatible }, { night: 1 }))
  }
})

test("Ear (3) case and controller versions never replace the earbuds firmware", () => {
  const versions = (...bytes: number[]) => decode(frame(0x405c, ...bytes), { firmware: "1.6.1" }, "B173")
  assert.deepEqual(versions(1, 0, 3, 21), { caseVersion: { box: "1.0.3.21" } })
  assert.deepEqual(versions(1, 0, 3, 21, 1, 0, 2, 8), {
    caseVersion: { box: "1.0.3.21", mcu: "1.0.2.8" },
  })
  assert.deepEqual(versions(1, 0, 3, 21, 0, 0, 0, 0), { caseVersion: { box: "1.0.3.21" } })
  for (const payload of [[1], [0, 0, 0, 0], [1, 0, 0, 2, 3], [255, 255, 255, 255]])
    assert.equal(versions(...payload).caseVersion, null)
  for (const model of models) {
    assert.ok(!queries(model).includes(0xc05c))
    if (model !== "B173") assert.deepEqual(decode(frame(0xc05c, 1, 2, 3, 4), {}, model), {})
  }
})
