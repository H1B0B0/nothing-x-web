// Run with the extracted ear_white_list.json from the pinned Nothing X version.
// Compare only public control identifiers. No hardware or Android runtime is used.
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { profile, revisions } from "../../src/device/models.ts"
import { defaultAction } from "../../src/device/gesturePlan.ts"

const models = JSON.parse(readFileSync(process.argv[2], "utf8"))
const observed = new Set()
let rules = 0,
  accepted = 0,
  excluded = 0
for (const { id, configs } of models) {
  const base = Object.entries(revisions).find(([, revision]) => id === revision)?.[0] ?? id
  for (const config of configs) {
    if (!config.defaultControl) {
      assert.equal(id, "B191")
      continue
    }
    const version = (config.minFirmware || config.maxFirmware || "1.0.1.1").replaceAll("*", "1")
    const controls = profile(base, version).controls
    const bytes = Buffer.from(config.defaultControl, "hex")
    assert.equal(bytes.length * 2, config.defaultControl.length)
    assert.equal(bytes.length, 1 + bytes[0] * 4)
    const keys = new Set()
    for (let i = 1; i < bytes.length; i += 4) {
      const [side, button, type, value] = bytes.subarray(i, i + 4)
      const key = [side, button, type].join(".")
      assert.ok(!keys.has(key), id + " duplicate " + key)
      const group = controls.find((g) => g.side === side && g.button === button && g.slots[type])
      if (!group) {
        assert.ok(
          (id === "B181" && type === 2) || (id === "B190" && type === 12),
          id + " unexpected " + key,
        )
        excluded++
        continue
      }
      keys.add(key)
      assert.ok(group.slots[type].includes(value), id + " unsupported " + key)
      assert.equal(defaultAction(base, version, group, type), value, id + " default " + key)
      accepted++
    }
    assert.equal(
      keys.size,
      controls.reduce((n, g) => n + Object.keys(g.slots).length, 0),
      id,
    )
    rules++
    observed.add(id)
  }
}
const totals = { references: observed.size, rules, accepted, excluded }
assert.deepEqual(totals, { references: 27, rules: 41, accepted: 292, excluded: 14 })
console.log(totals)
