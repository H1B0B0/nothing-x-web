import { precisionRanges, ranges, validBand, type Band } from "./bands.ts"

// The Android chart uses a 441 kHz reference. This models peaking filters,
// not a measured response or the sample rate of the Bluetooth connection.
const angular = (hz: number) => (2 * Math.PI * hz) / 441000

export function response(bands: Band[], low = 20, high = 20000) {
  if (
    !bands.length ||
    bands.length > 8 ||
    !(low >= 20 && low < high && high <= 20000) ||
    !Array.from(bands).every((b) => validBand(b, 20, 20000, 15))
  )
    throw Error("Courbe invalide")
  const sections = bands.map(({ gain, frequency, quality }) => {
    const center = angular(frequency)
    const alpha = Math.sin(center) / (2 * quality)
    const a = 10 ** (gain / 40)
    return { center: Math.cos(center), num: (alpha * a) ** 2, den: (alpha / a) ** 2 }
  })
  // Include exact centres alongside the log grid to preserve narrow peaks.
  const grid = new Set(Array.from({ length: 301 }, (_, i) => low * (high / low) ** (i / 300)))
  for (const { frequency } of bands) if (frequency >= low && frequency <= high) grid.add(frequency)
  return Array.from(grid)
    .sort((a, b) => a - b)
    .map((hz) => {
      const cos = Math.cos(angular(hz))
      const sin2 = Math.sin(angular(hz)) ** 2
      let db = 0
      // Squared magnitude after cancelling the common phase term in each biquad.
      for (const { center, num, den } of sections) {
        const d = (cos - center) ** 2
        db += 10 * Math.log10((d + num * sin2) / (d + den * sin2))
      }
      return { hz, db }
    })
}

// Variable-length main profiles can originate from a QR. Keep the existing
// positions, gains and order intact when suggesting a new neutral filter.
export function addBand(bands: Band[]) {
  if (!bands.length || bands.length >= 8) throw Error("Nombre de bandes invalide")
  const frequency = ranges.find(([, f]) => !bands.some((b) => b.frequency === f))![1]
  return [...bands, { frequency, gain: 0, quality: 1 }]
}

export function addPrecisionBand(bands: Band[]) {
  if (!bands.length || bands.length >= 4) throw Error("Nombre de bandes invalide")
  const preset = precisionRanges.find(([, f]) => !bands.some((b) => b.frequency === f))?.[1]
  if (preset !== undefined) return [...bands, { frequency: preset, gain: 0, quality: 1 }]
  const edges = [5000, ...bands.map((b) => b.frequency).sort((a, b) => a - b), 15000]
  let best = { ratio: 0, frequency: 8000 }
  for (let i = 0; i < edges.length - 1; i++) {
    const ratio = edges[i + 1] / edges[i]
    if (ratio > best.ratio) best = { ratio, frequency: Math.round(Math.sqrt(edges[i] * edges[i + 1])) }
  }
  return [...bands, { frequency: best.frequency, gain: 0, quality: 1 }]
}
