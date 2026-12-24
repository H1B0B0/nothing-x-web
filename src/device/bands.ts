// Fixed 8-band EQ, profile zero. Other layouts need their own parser.
export const ranges = [
  [20, 55, 99],
  [100, 110, 199],
  [200, 220, 399],
  [400, 440, 999],
  [1000, 1320, 2999],
  [3000, 3300, 5999],
  [6000, 6600, 11999],
  [12000, 13200, 20000],
]
export type Band = { gain: number; frequency: number; quality: number }
export const neutralBands = () => ranges.map(([, frequency]) => ({ gain: 0, frequency, quality: 1 }))
export const precisionRanges = [
  [5000, 5625, 6250],
  [6250, 6875, 7500],
  [7500, 8125, 8750],
  [8750, 9375, 10000],
]
export const neutralPrecision = () =>
  precisionRanges.map(([, frequency]) => ({ gain: 0, frequency, quality: 1 }))

export function validBand(band: Band, min: number, max: number, limit: number) {
  if (!band) return false
  const { gain, frequency, quality } = band
  return (
    [gain, frequency, quality].every(Number.isFinite) &&
    Math.abs(gain) <= limit &&
    frequency >= min &&
    frequency <= max &&
    quality >= 0.1 &&
    quality <= 10
  )
}
export function validBands(bands: Band[]) {
  return (
    Array.isArray(bands) &&
    bands.length === ranges.length &&
    ranges.every(([min, , max], i) => validBand(bands[i], min, max, 6))
  )
}
export function validFlexBands(bands: Band[], layout: "main" | "precision") {
  const max = layout === "precision" ? 4 : 8
  const [minHz, maxHz] = layout === "precision" ? [5000, 15000] : [20, 20000]
  return (
    Array.isArray(bands) &&
    bands.length >= 1 &&
    bands.length <= max &&
    bands.every((b) => validBand(b, minHz, maxHz, 15))
  )
}
const versionParts = (value?: string) =>
  /^\d+\.\d+\.\d+\.\d+$/.test(value ?? "") ? value!.split(".").map(Number) : null

function belowVersion(current: number[], target: number[]) {
  for (let i = 0; i < 4; i++) if (current[i] !== target[i]) return current[i] < target[i]
  return false
}

// B192 main and precision curves share one gain compensation header.
export function dualWaveTotalGain(main: Band[], precision: Band[] = [], firmware?: string) {
  const peak = Math.max(0, ...main.map((b) => b.gain), ...precision.map((b) => b.gain))
  const parsed = versionParts(firmware)
  if (parsed && belowVersion(parsed, [1, 0, 1, 46])) return Math.min(0, 6 - peak)
  const whole = Math.trunc(peak)
  return whole > 0 ? -whole : 0
}
export function decodeBands(bytes: Uint8Array, layout: "fixed" | "main" | "precision" = "fixed") {
  if (bytes.length < 2) return
  const count = bytes[1]
  const max = layout === "precision" ? 4 : 8
  if (layout === "fixed") {
    if (!count || count > max || bytes.length !== 6 + 13 * count || (bytes[0] !== 0 && bytes[0] !== 255))
      return
  } else {
    if (count === 0 && bytes.length === 2) return []
    if (count > max || bytes.length < 6 + 13 * count) return
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  if (!Number.isFinite(view.getFloat32(2, true))) return
  const bands: Band[] = []
  for (let i = 0; i < count; i++) {
    const offset = 6 + i * 13
    const filter = bytes[offset]
    if (layout === "fixed" ? filter !== 1 : filter > 2) return
    bands.push({
      gain: view.getFloat32(offset + 1, true) || 0,
      frequency: view.getFloat32(offset + 5, true) || 0,
      quality: view.getFloat32(offset + 9, true) || 0,
    })
  }
  if (layout === "fixed") return validBands(bands) ? bands : undefined
  const [min, maxHz] = layout === "precision" ? [5000, 15000] : [20, 20000]
  return bands.every((band) => validBand(band, min, maxHz, 15)) ? bands : undefined
}
export function encodeBands(bands: Band[]) {
  if (!validBands(bands)) throw Error("Bandes invalides")
  const bytes = new Uint8Array(110)
  const view = new DataView(bytes.buffer)
  bytes[1] = 8
  view.setFloat32(2, -Math.max(0, ...bands.map((b) => b.gain)), true)
  bands.forEach(({ gain, frequency, quality }, i) => {
    const start = 6 + i * 13
    bytes[start] = 1
    view.setFloat32(start + 1, gain, true)
    view.setFloat32(start + 5, frequency, true)
    view.setFloat32(start + 9, quality, true)
  })
  return bytes
}
export function encodeFlexBands(bands: Band[], totalGain: number, layout: "main" | "precision") {
  if (!validFlexBands(bands, layout) || !Number.isFinite(totalGain)) throw Error("Bandes invalides")
  const bytes = new Uint8Array(6 + bands.length * 13)
  const view = new DataView(bytes.buffer)
  bytes[0] = 0
  bytes[1] = bands.length
  view.setFloat32(2, totalGain, true)
  bands.forEach(({ gain, frequency, quality }, i) => {
    const start = 6 + i * 13
    bytes[start] = 1
    view.setFloat32(start + 1, gain, true)
    view.setFloat32(start + 5, frequency, true)
    view.setFloat32(start + 9, quality, true)
  })
  return bytes
}

// Simple EQ has a different layout. Preserve the three filters returned by
// the product (including its shelf frequencies) when adjusting the gains.
export function readSimple(bytes: Uint8Array) {
  if ((bytes.length !== 44 && bytes.length !== 53) || bytes[0] !== 3) return
  if (bytes.length === 53 && bytes.subarray(44).some((b) => b !== 0)) return
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  if (!Number.isFinite(view.getFloat32(1, true))) return
  const gains: number[] = []
  for (const [index, filter] of [1, 2, 0].entries()) {
    const start = 5 + index * 13
    if (bytes[start] !== filter) return
    const gain = view.getFloat32(start + 1, true)
    const hz = view.getFloat32(start + 5, true)
    const q = view.getFloat32(start + 9, true)
    if (!Number.isFinite(gain) || Math.abs(gain) > 6 || !(hz >= 20 && hz <= 20000 && q > 0 && q <= 10))
      return
    gains[filter] = gain
  }
  return { gains, filters: [...bytes.slice(5, 44)] }
}

export function simplePacket(filters: number[], gains: number[]) {
  if (
    filters.length !== 39 ||
    gains.length !== 3 ||
    !gains.every((v) => Number.isFinite(v) && Math.abs(v) <= 6)
  )
    throw Error("Courbe invalide")
  // Android SimpleEQEntity uses a five-byte header and three 13-byte filters.
  const bytes = new Uint8Array(44)
  bytes[0] = 3
  bytes.set(filters, 5)
  const view = new DataView(bytes.buffer)
  view.setFloat32(1, -Math.max(0, ...gains), true)
  for (const [i, filter] of [1, 2, 0].entries()) view.setFloat32(6 + i * 13, gains[filter], true)
  return bytes
}

export function demoSimple() {
  const bytes = new Uint8Array(44)
  const view = new DataView(bytes.buffer)
  bytes[0] = 3
  for (const [i, filter] of [1, 2, 0].entries()) {
    const offset = 5 + i * 13
    bytes[offset] = filter
    view.setFloat32(offset + 5, [140, 980, 3400][filter], true)
    view.setFloat32(offset + 9, [0.8, 0.7, 1][filter], true)
  }
  return readSimple(bytes)
}
