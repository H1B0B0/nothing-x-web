// Feed the inventory extracted from the Android tables into the real Session.
// This tests packet routing and readback. The simulated source does not prove
// that any particular physical device accepts these operations.
import assert from "node:assert/strict"
import { readFileSync, writeFileSync } from "node:fs"
import { setImmediate } from "node:timers/promises"
import { positions } from "../../src/device/finder.ts"
import { Session } from "../../src/device/session.ts"
import { profile, revisions } from "../../src/device/models.ts"
import { Decoder, encode } from "../../src/device/protocol.ts"
import { identifyWatch } from "../../src/device/watchModels.ts"
import { dialSizes } from "../../src/device/dial.ts"
import { variant } from "../../src/device/variants.ts"
globalThis.window = globalThis
const inputData = JSON.parse(readFileSync(process.argv[2], "utf8"))
const inventory = inputData.inventory ?? inputData
assert.ok(Object.keys(inventory).length > 0, "Empty inventory")
const result = {}
const unique = new Set()
const frameData = (bytes) => [...bytes]
const versionFor = (rule) =>
  (rule.limits.minFirmware || rule.limits.maxFirmware || "1.0.1.1").replaceAll("*", "1")

async function replay(model, hardware, rule) {
  const firmware = versionFor(rule)
  const fields = Object.entries(rule.buttons).map(([key, actions]) => ({
    location: key.split(".").map(Number),
    actions,
  }))
  const rows = fields.map(({ location, actions }) => [...location, actions.at(-1)])
  const decoder = new Decoder()
  const modes = [1, 2, 3, 4, 7, 5].filter((_, i) => rule.capabilities.ancLevel & (1 << i))
  const p = profile(model, firmware)
  assert.deepEqual(
    p.anc ? [...p.levels, 5, ...(p.passThrough ? [7] : [])].sort() : [],
    [...modes].sort(),
    hardware,
  )
  const dirac = rule.parameters.diracOpteo
  const mask = dirac || rule.capabilities.eq
  const presetIds = (dirac ? [7, 0, 1, 2, 3, 4, 5, 6, 8] : [0, 1, 2, 3, 5, 6, 7]).filter(
    (_, bit) => mask & (1 << bit),
  )
  if (mask)
    assert.deepEqual(
      [...p.presetIds, ...(p.customMode ? [p.customMode] : [])].sort(),
      [...presetIds].sort(),
      hardware,
    )
  let eq = presetIds[0] ?? 0
  const presets = [],
    boost = []
  let bass = [0, p.speaker ? 5 : 0]
  let night = [0, 0, 0],
    spatial = [0, 0]
  let standby = [1, 30, 0],
    detail = [0, 1]
  const extra = []
  let anc = 5
  const noise = [],
    finder = []
  const cells = p.batteryIds
  let input
  const warnings = [],
    writes = []
  const port = Object.assign(new EventTarget(), {
    open: async () => {},
    close: async () => {},
    readable: new ReadableStream({
      start(c) {
        input = c
      },
    }),
    writable: new WritableStream({
      write(bytes) {
        const [{ id, command, data }] = decoder.push(bytes)
        let reply = []
        switch (command) {
          case 0xc007:
            reply = [cells.length, ...cells.flatMap((id) => [id, 76])]
            break
          case 0xc042:
            reply = [...new TextEncoder().encode(firmware)]
            break
          case 0xc01e:
            reply = [1, anc === 4 ? 253 : anc === 7 ? 254 : anc === 5 ? 0 : anc, 0]
            break
          case 0xf00f:
            anc = data[1]
            noise.push(frameData(data))
            break
          case 0xf002:
            finder.push(frameData(data))
            break
          case 0xc002: {
            const row = finder.at(-1)
            reply = row.length === 1 ? [2, 2, row[0], 3, row[0]] : [1, ...row]
            break
          }
          case 0xc01f:
          case 0xc050:
            reply = [eq, 0]
            break
          case 0xc011:
            reply = standby
            break
          case 0xf00b:
            standby = frameData(data)
            extra.push(standby)
            break
          case 0xc069:
            reply = detail
            break
          case 0xf069:
            detail = frameData(data)
            extra.push(detail)
            break
          case 0xc04c:
          case 0xc06c:
          case 0xc068:
          case 0xc067:
            reply = [0]
            break
          case 0xc072:
            reply = night
            break
          case 0xc04f:
            reply = spatial
            break
          case 0xf076:
            assert.ok(p.speaker)
            night = frameData(data)
            extra.push(night)
            break
          case 0xf052:
            assert.ok(p.speaker)
            spatial = frameData(data)
            extra.push(spatial)
            break
          case 0xc04e:
            reply = bass
            break
          case 0xf051:
            bass = frameData(data)
            boost.push(bass)
            break
          case 0xf010:
          case 0xf01d:
            eq = data[0]
            presets.push([command, ...data])
            break
          case 0xc018:
            reply = [rows.length, ...rows.flat()]
            break
          case 0xf003: {
            const [count, side, button, kind, action] = data
            const row = rows.find(([s, b, k]) => s === side && b === button && k === kind)
            assert.equal(count, 1)
            assert.ok(row)
            row[3] = action
            writes.push(frameData(data))
            break
          }
          default:
            assert.ok(command < 0xf000)
        }
        const frame = encode(id, [command & 0x7fff, reply])
        // Split every reply inside the header to exercise stream buffering.
        input.enqueue(frame.slice(0, 5))
        input.enqueue(frame.slice(5))
      },
    }),
  })
  const session = new Session(port, model)
  let state
  session.onData = (s) => {
    state = s
  }
  session.onWarning = (w) => warnings.push(w)
  try {
    await session.start()
    await setImmediate()
    assert.equal(state.firmware, firmware)
    assert.equal(Object.values(state.battery)[0].percent, 76)
    for (const { location, actions } of fields) {
      const [side, common, type] = location
      for (const action of actions) {
        const before = writes.length
        session.change({ gesture: { side, common, type, action } })
        await setImmediate()
        assert.equal(writes.length, before + 1)
        assert.deepEqual(writes.at(-1), [1, ...location, action])
        assert.equal(
          state.gestures.find((g) => g.side === side && g.common === common && g.type === type)?.action,
          action,
        )
        assert.deepEqual(warnings, [])
        unique.add([hardware, ...location, action].join("."))
      }
    }
    for (const mode of [1, 2, 3, 4, 5, 7]) {
      if (!modes.includes(mode)) {
        assert.throws(() => session.change({ anc: mode }), hardware)
        continue
      }
      session.change({ anc: mode })
      await setImmediate()
      assert.equal(state.anc, mode)
      assert.deepEqual(noise.at(-1), [1, mode, 0])
    }
    assert.equal(noise.length, modes.length)
    for (const id of presetIds) {
      session.change({ eq: id })
      await setImmediate()
      assert.deepEqual(presets.at(-1), [dirac ? 0xf01d : 0xf010, id, 0])
      assert.equal(state.eq, id)
    }
    assert.equal(presets.length, presetIds.length)
    if (rule.capabilities.ultraBass) {
      const speaker = hardware === "E494" || hardware === "E495"
      const steps = speaker ? [5] : rule.parameters.ultraBassType === 3 ? [5, 10] : [2, 4, 6, 8, 10]
      for (const [index, strength] of steps.entries()) {
        session.change(speaker ? { speakerBoost: true } : { bass: { enabled: true, level: index + 1 } })
        await setImmediate()
        assert.deepEqual(boost.at(-1), [1, strength])
        assert.equal((state.speakerBass ?? state.bass).enabled, true)
      }
      if (speaker) {
        for (const level of [1, 2, 3, 4, 5]) {
          session.change({ speakerLevel: level })
          await setImmediate()
          assert.deepEqual(boost.at(-1), [1, 2 * level])
          assert.equal(state.speakerBass.strength, 2 * level)
        }
      }
      session.change(speaker ? { speakerBoost: false } : { bass: { enabled: false, level: 0 } })
      await setImmediate()
      assert.deepEqual(boost.at(-1), [0, speaker ? 10 : 0])
      assert.equal((state.speakerBass ?? state.bass).enabled, false)
    }
    if (p.speaker) {
      session.change({ eq: 0 })
      await setImmediate()
      for (const value of [1, 0]) {
        session.change({ spatial: value })
        await setImmediate()
        assert.deepEqual(extra.at(-1), [value, 0])
        assert.equal(state.spatial, value)
      }
      session.change({ night: 1 })
      await setImmediate()
      assert.equal(state.night, 1)
      for (const minutes of [30, 60, 120, 180, 240, 300, 360, 420, 480, 540, 600, 660, 720, 0]) {
        session.change({ nightDelay: minutes })
        await setImmediate()
        assert.deepEqual(extra.at(-1), [1, minutes % 256, minutes >> 8])
        assert.equal(state.nightMinutes, minutes)
      }
      session.change({ night: 0 })
      await setImmediate()
      assert.equal(state.night, 0)
    }
    if (rule.capabilities.powerOffTime) {
      for (const minutes of [60, 120, 180, 240, 30]) {
        session.change({ standbyDelay: minutes })
        await setImmediate()
        assert.deepEqual(extra.at(-1), [1, minutes, 0])
        assert.equal(state.standby.minutes, minutes)
      }
    }
    if (model === "B192") {
      for (const index of [1, 2, 3, 0]) {
        session.change({ detail: index })
        await setImmediate()
        assert.deepEqual(extra.at(-1), index ? [1, index - 1] : [0, 1])
        assert.equal(state.detail, index)
      }
    }
    const expected = {
      B181: [5],
      B191: [],
      E494: [],
      E495: [],
      B170: [6],
      B175: [6],
      B186: [6],
      B192: [6],
      B164: [6],
    }[model] ?? [2, 3]
    assert.deepEqual(positions(model), expected)
    for (const id of expected) {
      session.find(id)
      await setImmediate()
      assert.equal(state.finder.message, "Sonnerie confirmée")
      session.stopFinding()
      await setImmediate()
      assert.equal(state.finder.message, "Arrêt confirmé")
      assert.deepEqual(
        finder.slice(-2),
        id === 5
          ? [[1], [0]]
          : [
              [id, 1],
              [id, 0],
            ],
      )
    }
    assert.equal(finder.length, 2 * expected.length)
    assert.deepEqual(warnings, [])
    return {
      firmware,
      additional: extra.length,
      commands: writes.length,
      presets: presets.length,
      boost: boost.length,
      noise: noise.length,
      finder: finder.length,
    }
  } finally {
    await session.close()
  }
}

for (const [id, row] of Object.entries(inventory)) {
  if (row.watchCode) {
    const model = identifyWatch("", row.watchCode).model
    assert.equal(model.id, id)
    for (const sku of row.ids) assert.equal(identifyWatch("", sku).model.id, id)
    const { width, height, thumbWidth, thumbHeight, protocol } = dialSizes[id]
    const rule = row.rules.find((r) => r.parameters.dialWidth)
    const p = rule.parameters
    assert.deepEqual(
      [width, height, thumbWidth, thumbHeight, protocol],
      [p.dialWidth, p.dialHeight, p.dialThumbWidth, p.dialThumbHeight, rule.protocols.dialProtocol],
    )
    result[id] = {
      identifiers: row.ids.length,
      screen: [width, height],
      thumbnail: [thumbWidth, thumbHeight],
      protocol,
    }
  } else {
    const model = Object.keys(revisions).find((k) => revisions[k] === id) ?? id
    for (const sku of row.ids) assert.equal(variant(sku).model, model)
    const runs = []
    for (const rule of row.rules) runs.push(await replay(model, id, rule))
    result[id] = { identifiers: row.ids.length, model, runs }
  }
}
const runs = Object.values(result).flatMap((r) => r.runs || [])
const summary = {
  references: Object.keys(result).length,
  audioRules: runs.length,
  additional: runs.reduce((n, r) => n + r.additional, 0),
  writes: runs.reduce((n, r) => n + r.commands, 0),
  uniqueGestures: unique.size,
  presets: runs.reduce((n, r) => n + r.presets, 0),
  boost: runs.reduce((n, r) => n + r.boost, 0),
  noise: runs.reduce((n, r) => n + r.noise, 0),
  finder: runs.reduce((n, r) => n + r.finder, 0),
}
if (inputData.replay)
  assert.deepEqual({ summary, result }, inputData.replay, "The run differs from the packaged report")
console.log(summary)
if (process.argv[3]) writeFileSync(process.argv[3], JSON.stringify({ summary, result }, null, 2) + "\n")
