import { test } from "node:test"
import assert from "node:assert/strict"
import { addBand, response } from "../src/device/eqCurve.ts"
import { neutralBands, neutralPrecision, validBands, encodeBands } from "../src/device/bands.ts"
import { profileBytes, parseProfile, supported } from "../src/device/eqProfile.ts"
import { demo, update } from "../src/device/settings.ts"

test("peaking EQ sums in dB and respects exact centres, polarity and Q", () => {
  const b = { frequency: 1234, gain: 4.5, quality: 3 }
  const pair = response([b, b])
  assert.equal(pair[0].hz, 20)
  assert.equal(pair.at(-1)?.hz, 20000)
  assert.ok(Math.abs(pair.find(({ hz }) => hz === 1234)!.db - 9) < 1e-8)
  const width = (quality: number) => response([{ ...b, quality }], 1000, 1300)[0].db
  assert.ok(width(0.5) > width(5))
  assert.ok(response([b, { ...b, gain: -4.5 }]).every(({ db }) => Math.abs(db) < 1e-8))
  assert.ok(response(neutralBands()).every(({ db }) => db === 0))
  const mid = response(neutralPrecision(), 5000, 10000)
  assert.equal(mid[0].hz, 5000)
  assert.equal(mid.at(-1)!.hz, 10000)
  assert.throws(() => response([]))
  assert.throws(() => response([{ ...b, quality: NaN }]))
})

test("all B192 main lengths retain precision edits and never produce a fixed EQ write", () => {
  let main = [{ frequency: 333, gain: 12.5, quality: 2 }]
  const precision = neutralPrecision()
  precision[2] = { frequency: 7900, gain: -14.75, quality: 9.5 }
  for (let n = 1; n <= 8; n++) {
    assert.equal(main.length, n)
    const p = parseProfile(profileBytes("Détails", main, "B192", precision), "B192")
    assert.deepEqual(p.bands, main)
    assert.deepEqual(p.precision, precision)
    assert.throws(() => encodeBands(main))
    if (n === 8) break
    const next = addBand(main)
    assert.deepEqual(next.slice(0, n), main)
    assert.equal(next[n].gain, 0)
    main = next
  }
  assert.throws(() => addBand(main))
  for (const patch of [{}, { studio: 1 }, { spatial: 1 }]) {
    const connected = { ...demo("B192"), advanced: 1, ...patch }
    assert.throws(() => update("B192", connected, { bands: neutralBands() }))
  }
})

test("precision segments, partial curves and sparse edits fail closed", () => {
  const main = neutralBands()
  const precision = neutralPrecision()
  assert.ok(supported("B192", main, precision))
  assert.ok(!supported("B173", main, precision))
  assert.ok(!supported("B192", main, precision.slice(1)))
  assert.ok(!supported("B192", main, [...precision].reverse()))
  for (const entry of precision) {
    entry.frequency += 630
    assert.ok(!supported("B192", main, precision))
    entry.frequency -= 630
  }
  delete main[2]
  assert.equal(validBands(main), false)
  assert.equal(supported("B192", main), false)
  assert.throws(() => encodeBands(main))
  assert.throws(() => profileBytes("Détails", main, "B192", precision))
})
