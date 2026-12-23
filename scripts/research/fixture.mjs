// Retain only the facts needed for offline compatibility checks. Keep one
// reference per line so adding a product does not rewrite other test cases.
import { readFileSync, writeFileSync } from "node:fs"
import assert from "node:assert/strict"

const data = JSON.parse(readFileSync(process.argv[2], "utf8"))
const inventory = data.inventory ?? data
assert.ok(Object.keys(inventory).length > 0)

const fields = (obj, keys) => Object.fromEntries(keys.map((k) => [k, obj[k]]))
const entries = Object.entries(inventory).map(([id, device]) => {
  assert.match(id, /^[BDE]\d{3}$/)
  const { ids, watchCode } = device
  const rules = device.rules.map((r) => ({
    limits: fields(r.limits, ["minFirmware", "maxFirmware"]),
    parameters: fields(r.parameters, [
      "diracOpteo",
      "ultraBassType",
      "dialWidth",
      "dialHeight",
      "dialThumbWidth",
      "dialThumbHeight",
    ]),
    protocols: fields(r.protocols, ["appNotificationProtocol", "quickReplyProtocol", "dialProtocol"]),
    capabilities: r.capabilities,
    buttons: r.buttons,
  }))
  const row = JSON.stringify({ ids, watchCode, rules })
  assert.ok(rules.every((r) => Object.values(r.capabilities).every(Number.isInteger)))
  return "  " + JSON.stringify(id) + ": " + row
})
writeFileSync(process.argv[3], "{\n" + entries.join(",\n") + "\n}\n")
