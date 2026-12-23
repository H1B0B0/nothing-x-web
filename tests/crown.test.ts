import { test } from "node:test"
import assert from "node:assert/strict"
import { quickActions, changeActions } from "../src/device/cmf/quickActions.ts"
const crown = (b: Uint8Array<ArrayBuffer>) => quickActions(b, 18).map((row) => row.code)
const changeCrown = (b: Uint8Array<ArrayBuffer>, actions: number[]) => changeActions(b, 18, actions)
const record = Uint8Array.of(
  1,
  18,
  0,
  5,
  0,
  2,
  0,
  0,
  0,
  18,
  1,
  1,
  0,
  0,
  0,
  0,
  0,
  18,
  2,
  1,
  0,
  0,
  0,
  0,
  0,
)
test("separate crown assignments retain existing workout data until explicitly changed", () => {
  const edited = changeCrown(record, [5, 2, 4])
  assert.deepEqual(crown(edited), [5, 2, 4])
  assert.equal(changeCrown(edited, [4, 1, 0])[5], 0)
  assert.equal(edited[5], 2)
  assert.equal(record[19], 1)
})
test("unknown contexts, companion-only actions and malformed crown records fail closed", () => {
  for (const [i, v] of [
    [0, 0],
    [1, 19],
    [2, 2],
    [4, 1],
    [9, 17],
    [10, 0],
    [11, 3],
    [13, 1],
    [19, 6],
    [24, 1],
  ]) {
    const bad = record.slice()
    bad[i] = v
    assert.throws(() => crown(bad))
  }
  for (const a of [
    [12, 1, 0],
    [1, 0, 0],
    [0, 3, 0],
    [0, 2, 6],
    [0, 1],
    [0, 1, -1],
  ])
    assert.throws(() => changeCrown(record, a))
  assert.throws(() => crown(record.slice(1)))
})
