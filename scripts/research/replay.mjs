// Feed the inventory extracted from the Android tables into the real Session.
// This tests packet routing and readback. The simulated source does not prove
// that any particular physical device accepts these operations.
import assert from "node:assert/strict"
import { readFileSync, writeFileSync } from "node:fs"
import { setImmediate } from "node:timers/promises"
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
            reply = [1, profile(model).batteryIds[0], 76]
            break
          case 0xc042:
            reply = [...new TextEncoder().encode(firmware)]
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
    return { firmware, commands: writes.length }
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
  writes: runs.reduce((n, r) => n + r.commands, 0),
  uniqueGestures: unique.size,
}
if (inputData.replay)
  assert.deepEqual({ summary, result }, inputData.replay, "The run differs from the packaged report")
console.log(summary)
if (process.argv[3]) writeFileSync(process.argv[3], JSON.stringify({ summary, result }, null, 2) + "\n")
