import test from "node:test"
import assert from "node:assert/strict"
import { existsSync } from "node:fs"
import { ModelReader } from "../src/device/fastPair.ts"
import { variant } from "../src/device/variants.ts"

test("recognize a split Model ID following unrelated Fast Pair messages", () => {
  const bytes = Uint8Array.of(3, 3, 0, 2, 1, 2, 3, 1, 0, 3, 0xc1, 0xeb, 0xfd)
  for (let i = 0; i < bytes.length; i++) {
    const decoder = new ModelReader()
    assert.equal(decoder.push(bytes.slice(0, i)), undefined)
    assert.deepEqual(decoder.push(bytes.slice(i)), {
      model: "B173",
      sku: "C1EBFD",
      color: "Blanc",
      image: "/ear-3-white.webp",
    })
  }
  assert.throws(() => new ModelReader().push(Uint8Array.of(3, 1, 0, 3, 0, 0, 0)))
  assert.throws(() => new ModelReader().push(Uint8Array.of(3, 1, 255, 255)))
})

test("product IDs distinguish finishes on Ear and CMF", () => {
  for (const [id, model, color] of [
    ["31D53D", "B181", "Blanc"],
    ["624011", "B181", "Noir"],
    ["DEE8C0", "B155", "Noir"],
    ["7D46E5", "B173", "Noir"],
    ["056133", "B173", "Noir"],
    ["2B353E", "B172", "Bleu"],
    ["5F8F82", "B163", "Orange"],
  ]) {
    const product = variant(id)!
    assert.equal(product.model, model)
    assert.equal(product.color, color)
    assert.ok(existsSync("public" + product.image))
  }
})
