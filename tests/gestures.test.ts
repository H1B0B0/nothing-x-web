import { test } from "node:test"
import assert from "node:assert/strict"
import { setImmediate } from "node:timers/promises"
import { decode, demo, update, type State } from "../src/device/settings.ts"
import { defaultAction, planGestures, sameControls } from "../src/device/gesturePlan.ts"
import { actionName, gestureName } from "../src/device/gestureGuide.ts"
import { profile, type Model } from "../src/device/models.ts"
import { Session } from "../src/device/session.ts"
import { Decoder, encode, type Frame } from "../src/device/protocol.ts"

test("default controls follow hardware and the Ear (stick) ANC firmware boundary", () => {
  const value = (model: Model, side: number, button: number, type: number, version?: string) => {
    const group = profile(model, version).controls.find((g) => g.side === side && g.button === button)!
    return defaultAction(model, version, group, type)
  }
  assert.equal(value("B157", 2, 1, 7), undefined)
  assert.equal(value("B157", 2, 1, 7, "1.0.1.80"), 19)
  assert.equal(value("B157", 3, 1, 7, "1.0.1.80"), 18)
  assert.equal(value("B157", 3, 1, 7, "1.0.2.0"), 10)
  assert.equal(value("B189", 2, 1, 7), 19)
  assert.equal(value("B173", 4, 1, 7), 11)
  assert.equal(value("B190", 3, 1, 11), 37)
  assert.equal(value("B170", 6, 10, 7), 1)
  assert.equal(value("B175", 6, 5, 1), 35)
  assert.equal(value("E494", 7, 1, 7), 28)
  assert.equal(value("B195", 3, 1, 2), undefined)
  assert.equal(gestureName("B172", 2, 1, 9), "Double toucher puis maintien")
  assert.equal(gestureName("B172", 4, 1, 2), "Double pression")
  assert.equal(actionName(31, []), "Actualités Nothing")
})

test("copy to one ear leaves the source, media and in-call buttons independent", () => {
  const state = demo("B172")
  const rows = state.gestures!
  const from = rows.find((g) => g.side === 2 && g.type === 2)!
  from.action = 9
  const gestureBatch = planGestures("B172", undefined, rows, 3, 1, "mirror")!
  const job = update("B172", state, { gestureBatch })
  assert.deepEqual(job.write, [0xf003, [1, 3, 1, 2, 9]])
  assert.equal(job.read, 0xc018)
  assert.deepEqual(
    job.patch.gestures!.filter((g) => g.side !== 3),
    rows.filter((g) => g.side !== 3),
  )
  assert.equal(planGestures("B172", undefined, rows, 4, 9, "mirror"), undefined)
  const reset = planGestures("B172", undefined, rows, 4, 9, "defaults")!
  assert.deepEqual(update("B172", state, { gestureBatch: reset }).write, [
    0xf003,
    [2, 4, 9, 2, 1, 4, 9, 3, 1],
  ])
  const stale = structuredClone(state)
  stale.gestures!.find((g) => g.side === 2 && g.type === 2)!.action = 11
  assert.throws(() => update("B172", stale, { gestureBatch }))
  assert.throws(() => update("B172", state, { gestureBatch: { ...gestureBatch, after: [from] } }))
  assert.ok(sameControls(rows, rows.toReversed()))
})

test("duplicate slots, incomplete groups, and handset-only actions block batch writes", () => {
  const rows = demo("B173").gestures!
  const read = (...data: number[]) =>
    decode({ command: 0x4018, id: 4, data: Uint8Array.of(...data) }, {}, "B173")
  assert.deepEqual(read(2, 2, 1, 7, 10, 2, 1, 7, 22), {})
  assert.deepEqual(read(2, 2, 1, 7, 10), {})
  assert.equal(planGestures("B173", undefined, rows.slice(1), 2, 1, "defaults"), undefined)
  assert.equal(planGestures("B173", undefined, rows.slice(1), 3, 1, "mirror"), undefined)
  rows[0].action = 31
  assert.equal(planGestures("B173", undefined, rows, 2, 1, "defaults"), undefined)
  assert.equal(planGestures("B173", undefined, rows, 3, 1, "mirror"), undefined)
  const event = (...data: number[]) =>
    decode({ command: 0x6014, id: 0, data: Uint8Array.of(...data) }, {}, "B173")
  assert.equal(event(31).magicEvent?.action, 31)
  assert.deepEqual(event(31, 1), {})
  assert.deepEqual(event(5), {})
})

Object.defineProperty(globalThis, "window", { value: globalThis })
for (const mode of ["success", "stale", "malformed", "partial"] as const) {
  test("multi-record readback · " + mode, async (t) => {
    let input!: ReadableStreamDefaultController<Uint8Array>
    const requests: Frame[] = []
    const warnings: string[] = []
    let state: State = {}
    const decoder = new Decoder()
    let reads = 0
    let slots = [
      [4, 9, 2, 3],
      [4, 9, 3, 26],
      [4, 1, 2, 9],
    ]
    const port = Object.assign(new EventTarget(), {
      open: async () => {},
      close: async () => {},
      readable: new ReadableStream<Uint8Array>({
        start(controller) {
          input = controller
        },
      }),
      writable: new WritableStream<Uint8Array>({
        write(bytes) {
          const [frame] = decoder.push(bytes)
          requests.push(frame)
          const { id, command } = frame
          let data = command === 0xc007 ? [1, 2, 60] : [0]
          if (command === 0xc018) {
            reads++
            if (reads === 2 && mode === "stale") slots[0][3] = 25
            data = reads === 2 && mode === "malformed" ? [2, 0] : [slots.length, ...slots.flat()]
          }
          if (command === 0xf003) {
            slots = [
              [4, 1, 2, 9],
              [4, 9, 3, 1],
              [4, 9, 2, mode === "partial" ? 3 : 1],
            ]
          }
          input.enqueue(encode(id, [command & 0x7fff, data]))
        },
      }),
    }) as unknown as SerialPort
    const session = new Session(port, "B172")
    t.after(() => session.close())
    session.onData = (s) => {
      state = s
    }
    session.onWarning = (s) => warnings.push(s)
    await session.start()
    await setImmediate()
    const gestureBatch = planGestures("B172", undefined, state.gestures, 4, 9, "defaults")!
    requests.length = 0
    session.change({ gestureBatch })
    await setImmediate()
    if (mode === "partial") await new Promise((r) => setTimeout(r, 140))
    if (mode === "success" || mode === "partial") {
      assert.deepEqual([...requests[1].data], [2, 4, 9, 2, 1, 4, 9, 3, 1])
      assert.deepEqual(
        requests.map((r) => r.command),
        mode === "partial" ? [0xc018, 0xf003, 0xc018, 0xc018] : [0xc018, 0xf003, 0xc018],
      )
    } else
      assert.deepEqual(
        requests.map((r) => r.command),
        [0xc018],
      )
    assert.equal(warnings.length, mode === "success" ? 0 : 1)
  })
}
