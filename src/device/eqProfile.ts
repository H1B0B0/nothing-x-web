import { validBands, validBand, precisionRanges, type Band } from "./bands.ts"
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
export function supported(model: Model, bands: Band[], precision?: Band[]) {
  if (!eqNames[model]) return false
  if (model !== "B192") return !precision && validBands(bands)
  return (
    Array.isArray(bands) &&
    bands.length >= 1 &&
    bands.length <= 8 &&
    Array.from(bands).every((b) => validBand(b, 20, 20000, 15)) &&
    (precision === undefined ||
      (Array.isArray(precision) &&
        precision.length === precisionRanges.length &&
        precisionRanges.every(([min, , max], i) => validBand(precision[i], min, max, 15))))
  )
}
function encodeCurve(type: number, bands: Band[]) {
  const bytes = new Uint8Array(2 + bands.length * 12)
  const view = new DataView(bytes.buffer)
  bytes.set([type, bytes.length - 2])
  bands.forEach(({ gain, frequency, quality }, i) => {
    view.setFloat32(2 + i * 12, gain, true)
    view.setFloat32(6 + i * 12, frequency, true)
    view.setFloat32(10 + i * 12, quality, true)
  })
  return bytes
}
function decodeCurve(raw: Uint8Array) {
  if (raw.length % 12 || raw.length > 96) throw Error(invalid)
  const view = new DataView(raw.buffer, raw.byteOffset, raw.byteLength)
  return Array.from({ length: raw.length / 12 }, (_, i) => ({
    gain: view.getFloat32(i * 12, true),
    frequency: view.getFloat32(i * 12 + 4, true),
    quality: view.getFloat32(i * 12 + 8, true),
  }))
}
export function profileBytes(name: string, bands: Band[], model: Model, precision?: Band[]) {
  const device = eqNames[model]
  if (!device || !supported(model, bands, precision) || !validName(name)) throw Error(invalid)
  const title = new TextEncoder().encode(name.trim())
  const tag = new TextEncoder().encode(device)
  return Uint8Array.of(
    ...encodeCurve(0, bands),
    ...(precision ? encodeCurve(3, precision) : []),
    1,
    title.length,
    ...title,
    2,
    tag.length,
    ...tag,
  )
}

export function parseProfile(bytes: Uint8Array, model: Model) {
  if (bytes.length > 612 || !eqNames[model]) throw Error(invalid)
  const sections = new Map<number, Uint8Array>()
  for (let i = 0; i < bytes.length;) {
    const type = bytes[i++],
      size = bytes[i++]
    if (type === 3 && model !== "B192")
      throw Error("Ce profil utilise un haut-parleur supplémentaire. Import impossible sans ses bandes.")
    if (type > 3 || sections.has(type) || !size || i + size > bytes.length) throw Error(invalid)
    sections.set(type, bytes.subarray(i, i + size))
    i += size
  }
  const raw = sections.get(0)
  const name = text.decode(sections.get(1))
  const device = text.decode(sections.get(2))
  if (!raw || !validName(name)) throw Error(invalid)
  if (sections.has(2) && device !== eqNames[model])
    throw Error("Ce profil est destiné à un autre modèle.")
  const mid = sections.get(3)
  const bands = decodeCurve(raw)
  const precision = mid ? decodeCurve(mid) : undefined
  if (!supported(model, bands, precision))
    throw Error("Les bandes dépassent les limites de cet éditeur. Aucun réglage modifié.")
  return { name, bands, device, ...(precision ? { precision } : {}) }
}

export async function exportProfile(name: string, bands: Band[], model: Model, precision?: Band[]) {
  const blob = new Blob([profileBytes(name, bands, model, precision)])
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
