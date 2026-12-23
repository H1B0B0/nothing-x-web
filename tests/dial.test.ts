import test from "node:test"
import assert from "node:assert/strict"
import { photoDial } from "../src/device/dial.ts"
function solid(size: number, r: number, g: number, b: number) {
  const data = new Uint8ClampedArray(size * size * 4)
  for (let i = 0; i < data.length; i += 4) data.set([r, g, b, 255], i)
  return { width: size, height: size, data } as ImageData
}
test("D398 backgrounds have two independent raw RGB565 LZ4 blocks", () => {
  const a = solid(466, 255, 0, 0),
    b = solid(270, 0, 255, 0)
  const file = photoDial("D398", a, b)
  const view = new DataView(file.buffer)
  let pos = 20
  for (const [size, color] of [
    [466, 0xf800],
    [270, 0x07e0],
  ]) {
    const end = pos + 8 + view.getUint32(pos + 4, true)
    pos += 8
    assert.equal(file[pos++], 240)
    let len = 15
    while (file[pos] === 255) {
      len += 255
      pos++
    }
    len += file[pos++]
    assert.equal(len, size * size * 2)
    assert.equal(pos + len, end)
    assert.equal(view.getUint16(pos, true), 0)
    assert.equal(view.getUint16(pos + size * size + size, true), color)
    pos = end
  }
  assert.equal(pos, file.length - 4)
  assert.throws(() => photoDial("D399", a, b))
  assert.throws(() => photoDial("D398", b, a))
})
