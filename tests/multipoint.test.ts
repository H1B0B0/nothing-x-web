import test from "node:test"
import assert from "node:assert/strict"
import { Multipoint, readHosts, type SourceList } from "../src/device/multipoint.ts"

const host = (flags: number, id: number, name: string) => {
  const raw = new TextEncoder().encode(name)
  return [flags, 1, 2, 3, 4, 5, id, raw.length, ...raw]
}
const peers = Uint8Array.of(1, 1, 2, ...host(17, 1, "Home"), ...host(0, 2, "Home"))
test("multipoint rejects truncated, ambiguous and overlong host records", () => {
  for (let i = 0; i < peers.length; i++) assert.equal(readHosts(peers.slice(0, i)), undefined)
  assert.equal(readHosts(Uint8Array.of(1, 1, 1, ...host(2, 1, "test"))), undefined)
  assert.equal(readHosts(Uint8Array.of(...peers, 0)), undefined)
  assert.equal(readHosts(Uint8Array.of(1, 1, 1, ...host(0, 2, "abc\u202etest")))![0].name, "abctest")
  const clipped = Uint8Array.of(1, 1, 1, 0, 1, 2, 3, 4, 5, 6, 128, ...Array(30).fill(65), 195)
  assert.equal(readHosts(clipped)![0].name, "A".repeat(30) + "…")
})

test("only complete, owner-identified lists allow changing a secondary peer", () => {
  const m = new Multipoint(() => {})
  let list!: SourceList
  const off = m.open((s) => (list = s))
  assert.deepEqual(m.next(), [0xc028, [0]])
  m.receive(peers)
  assert.deepEqual(m.next(), [0xc028, [2]])
  m.receive(peers)
  assert.equal(m.queued, false)
  assert.equal(list.sources.length, 2)
  assert.equal("address" in list.sources[0], false)
  m.change(0, list.sources[0])
  assert.equal(m.queued, false)
  m.change(1, list.sources[1])
  assert.deepEqual(m.next(), [0xf01b, [1, 1, 2, 3, 4, 5, 2]])
  off()
  m.onEvent()
  assert.equal(m.queued, false)
  for (const flags of [
    [1, 0],
    [17, 17],
    [16, 0],
  ]) {
    m.open((s) => (list = s))
    m.next()
    m.receive(Uint8Array.of(1, 1, 2, ...host(flags[0], 1, "a"), ...host(flags[1], 2, "b")))
    m.next()
    m.receive(Uint8Array.of(1, 1, 0))
    assert.equal(
      list.sources.some((s) => s.canChange),
      false,
    )
    m.close()
  }
})
test("stale and incomplete peer lists stay read-only", () => {
  const m = new Multipoint(() => {})
  let list!: SourceList
  m.open((s) => (list = s))
  m.next()
  m.receive(peers)
  const second = m.next()!
  m.sent(second)
  assert.match(list.message, /incomplète/)
  assert.equal(
    list.sources.some((s) => s.canChange),
    false,
  )
  m.refresh()
  m.next()
  m.receive(peers)
  m.next()
  m.receive(Uint8Array.of(1, 1, 0))
  const stale = list.sources[1]
  m.refresh()
  m.next()
  m.receive(peers)
  m.next()
  m.receive(Uint8Array.of(1, 1, 0))
  m.change(1, stale)
  assert.equal(m.queued, false)
})
