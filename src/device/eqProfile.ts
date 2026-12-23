import { validBands, type Band } from "./bands.ts"
import type { Model } from "./models.ts"

// Android compares a tagged QR against the Bluetooth name, not the catalogue title.
// Use factory names only. A user's custom alias should never be shared implicitly.
export const eqNames: Partial<Record<Model, string>> = {
  B155: "Ear (2)",
  B157: "Ear (Stick)",
  B170: "Nothing Headphone (1)",
  B171: "Nothing Ear",
  B173: "Nothing Ear (3)",
  B174: "Nothing Ear (open)",
  B186: "Nothing Headphone (a)",
  B190: "Nothing Ear (3a)",
  B192: "Nothing Headphone (1) Pro",
}

const invalid = "Profil EQ invalide ou non pris en charge."
const text = new TextDecoder("utf-8", { fatal: true })
function validName(value: string) {
  return (
    value.trim().length > 0 &&
    !/[\p{Cc}\p{Cf}]/u.test(value) &&
    new TextEncoder().encode(value).length <= 255
  )
}

// QRCodeUtil.parameterBuilder uses a different representation than Bluetooth.
// Type, byte length, then value. No gain header or filter ID in the band data.
export function profileBytes(name: string, bands: Band[], model: Model) {
  const device = eqNames[model]
  if (!device || !validBands(bands) || !validName(name)) throw Error(invalid)
  const title = new TextEncoder().encode(name.trim())
  const tag = new TextEncoder().encode(device)
  const bytes = new Uint8Array(102 + title.length + tag.length)
  const view = new DataView(bytes.buffer)
  bytes.set([0, 96])
  bands.forEach(({ gain, frequency, quality }, i) => {
    const start = 2 + i * 12
    view.setFloat32(start, gain, true)
    view.setFloat32(start + 4, frequency, true)
    view.setFloat32(start + 8, quality, true)
  })
  bytes.set([1, title.length, ...title, 2, tag.length, ...tag], 98)
  return bytes
}

export function parseProfile(bytes: Uint8Array, model: Model) {
  if (bytes.length > 612 || !eqNames[model]) throw Error(invalid)
  const sections = new Map<number, Uint8Array>()
  for (let i = 0; i < bytes.length;) {
    const type = bytes[i++],
      size = bytes[i++]
    if (type === 3)
      throw Error("Ce profil utilise un haut-parleur supplémentaire. Import impossible sans ses bandes.")
    if (type > 2 || sections.has(type) || !size || i + size > bytes.length) throw Error(invalid)
    sections.set(type, bytes.subarray(i, i + size))
    i += size
  }
  const raw = sections.get(0)
  const name = text.decode(sections.get(1))
  const device = text.decode(sections.get(2))
  if (!raw || raw.length !== 96 || !validName(name)) throw Error(invalid)
  if (sections.has(2) && device !== eqNames[model])
    throw Error("Ce profil est destiné à un autre modèle.")
  const view = new DataView(raw.buffer, raw.byteOffset, raw.byteLength)
  const bands = Array.from({ length: 8 }, (_, i) => ({
    gain: view.getFloat32(i * 12, true),
    frequency: view.getFloat32(i * 12 + 4, true),
    quality: view.getFloat32(i * 12 + 8, true),
  }))
  if (!validBands(bands))
    throw Error("Les bandes dépassent les limites de cet éditeur. Aucun réglage modifié.")
  return { name, bands, device }
}

export async function exportProfile(name: string, bands: Band[], model: Model) {
  const blob = new Blob([profileBytes(name, bands, model)])
  const compressed = blob.stream().pipeThrough(new CompressionStream("gzip"))
  return btoa(String.fromCharCode(...new Uint8Array(await new Response(compressed).arrayBuffer())))
}

export async function importProfile(value: string, model: Model) {
  if (!value || value.length > 1024 || !/^[a-zA-Z0-9+/]+={0,2}$/.test(value)) throw Error(invalid)
  const compressed = Uint8Array.from(atob(value), (v) => v.charCodeAt(0))
  const reader = new Blob([compressed]).stream().pipeThrough(new DecompressionStream("gzip")).getReader()
  const bytes = new Uint8Array(612)
  let used = 0
  try {
    while (true) {
      const { value: chunk, done } = await reader.read()
      if (done) break
      if (chunk.length > bytes.length - used) throw Error(invalid)
      bytes.set(chunk, used)
      used += chunk.length
    }
  } finally {
    await reader.cancel().catch(() => {})
  }
  return parseProfile(bytes.subarray(0, used), model)
}
