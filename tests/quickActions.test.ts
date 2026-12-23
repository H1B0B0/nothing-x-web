import { test } from "node:test"
import assert from "node:assert/strict"
import { quickActions, type Gesture } from "../src/device/cmf/quickActions.ts"
function snapshot(id: Gesture) {
  const bytes = new Uint8Array(44).subarray(3)
  bytes[0] = 1
  for (const [slot, action] of [5, 3, 5, 1, 1].entries()) bytes.set([id, slot, action, 0], 1 + 8 * slot)
  bytes[5] = 2
  return bytes
}
for (const id of [0x31, 0x34] as const) {
  test("D399 quick gesture " + id + " maps five separate contexts and a sport", () => {
    const bytes = snapshot(id)
    const original = bytes.slice()
    const rows = quickActions(bytes, id)
    assert.equal(rows[0].sport, "Course")
    assert.deepEqual(
      rows.map((row) => row.action),
      [
        "Démarrer un sport",
        "Ignorer l’appel",
        "Baisser le volume",
        "Pause ou reprise",
        "Prendre une photo",
      ],
    )
    assert.deepEqual(bytes, original)
    bytes[5] = 0
    bytes[3] = 16
    assert.equal(quickActions(bytes, id)[0].action, "Messages")
    bytes[3] = 18
    assert.equal(quickActions(bytes, id)[0].action, "Exercices")
  })
}
test("D399 context IDs, byte order, unknown actions and unrelated payloads are validated", () => {
  const bytes = snapshot(0x31)
  bytes[5] = 0
  for (const [pos, value] of [
    [0, 0],
    [1, 18],
    [9, 0x34],
    [18, 1],
    [3, 17],
    [4, 1],
    [11, 4],
    [19, 6],
    [27, 2],
    [35, 2],
    [37, 1],
  ]) {
    const changed = bytes.slice()
    changed[pos] = value
    assert.throws(() => quickActions(changed, 0x31))
  }
  assert.throws(() => quickActions(bytes, 0x34))
  assert.throws(() => quickActions(bytes.subarray(0, 40), 0x31))
  assert.throws(() => quickActions(Uint8Array.of(...bytes, 0), 0x31))
})
test("all 32 QuickGesturesType codes are local to the expected context", () => {
  const counts = [18, 4, 6, 2, 2]
  for (const [slot, count] of counts.entries()) {
    const valid: number[] = []
    for (let code = 0; code <= 20; code++) {
      const bytes = snapshot(0x34)
      bytes[5] = 0
      bytes[slot * 8 + 3] = code
      try {
        quickActions(bytes, 0x34)
        valid.push(code)
      } catch (error) {
        assert.match((error as Error).message, /Affectations/)
      }
    }
    assert.equal(valid.length, count)
    assert.equal(valid.at(-1), slot === 0 ? 18 : count - 1)
  }
})
