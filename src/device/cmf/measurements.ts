import type { WatchModel } from "../watchModels.ts"
import type { Bytes } from "./frames.ts"

const invalid = "Relevé de montre non reconnu."
const dataView = (b: Bytes) => new DataView(b.buffer, b.byteOffset, b.byteLength)
const validTime = (time: number) => time >= 1672531200 && time < 4102444800

// A078 on D398 is big-endian, unlike the stored 0056 counters.
// A missing pulse before sensor lock does not invalidate movement data.
export function workoutSnapshot(b: Bytes) {
  if (b.length !== 19) throw Error(invalid)
  const view = dataView(b)
  const bpm = b[0] || undefined
  const kcal = view.getUint16(1)
  const steps = view.getUint32(3)
  const metres = view.getUint32(7)
  if (bpm !== undefined && (bpm < 30 || bpm > 230)) throw Error(invalid)
  // Ignore out-of-range or sentinel counters independently. The final
  // eight bytes have no confirmed interpretation.
  return {
    bpm,
    kcal: kcal <= 10000 ? kcal : undefined,
    steps: steps <= 250000 ? steps : undefined,
    metres: metres <= 500000 ? metres : undefined,
  }
}
export type WorkoutSnapshot = ReturnType<typeof workoutSnapshot>

// Options offered by the Watch 3 Pro controller in Nothing X 3.10.7.
export const pulseMinutes = [1, 3, 5, 10] as const
export function pulseUpdate(minutes: number) {
  if (!pulseMinutes.some((value) => value === minutes)) throw Error(invalid)
  const data = new Uint8Array(10)
  data.set([1, 1])
  dataView(data).setUint32(2, minutes * 60, true)
  return data
}

// A08C carries a status, a sensor ID and an interval in seconds.
// Only accept the selector requested by the D399 heart-rate query.
export function heartInterval(b: Bytes) {
  if ((b.length !== 6 && b.length !== 10) || b[0] !== 1 || b[1] !== 1 || b.subarray(6).some(Boolean))
    throw Error(invalid)
  const seconds = dataView(b).getUint32(2, true)
  if (!seconds || seconds % 60 !== 0 || seconds > 3600) throw Error(invalid)
  return seconds / 60
}

export function vitality(b: Bytes) {
  if ((b.length !== 9 && b.length !== 27) || b[0] !== 1) throw Error(invalid)
  const v = dataView(b),
    time = v.getUint32(1, true)
  const readScore = (position: number) => {
    const score = v.getUint32(position, true) / 1000
    if (score > 1000) throw Error(invalid)
    return score
  }
  if (!validTime(time)) throw Error(invalid)
  const score = readScore(5)
  const levels =
    b.length === 27
      ? [0, 1, 2].map((i) => ({ points: readScore(9 + 4 * i), minutes: v.getUint16(21 + 2 * i, true) }))
      : undefined
  if (levels && levels.reduce((sum, r) => sum + r.minutes, 0) > 1440) throw Error(invalid)
  return { time, score, levels }
}

// D399's FFFF A0C1 record contains a 32-byte course plan, then N seven-byte
// records. No interpretation of the records or plan contents is attempted.
export function coachCount(b: Bytes) {
  if (b[0] !== 1 || b.length !== 34 + 7 * b[33]) throw Error(invalid)
  return b[33]
}

export function activity(id: WatchModel["id"], view: DataView) {
  if (view.byteLength !== 32) throw Error(invalid)
  const start = view.getUint32(0, true),
    steps = view.getUint32(4, true),
    distance = view.getUint32(8, true)
  if (!validTime(start) || steps > 300000) throw Error(invalid)
  const padding = new Uint8Array(view.buffer, view.byteOffset + 19, 13)
  if (padding.some(Boolean)) throw Error(invalid)
  // 3 Pro overlays the upper two bytes of the earlier calorie field with
  // active time. The unit for that field remains unknown.
  if (id === "D399") {
    const kcal = view.getUint16(12, true),
      standing = view.getUint8(16),
      total = view.getUint16(17, true)
    if (
      distance > 1500000 ||
      kcal > 30000 ||
      standing > 24 ||
      total > 30000 ||
      (total > 0 && total < kcal)
    )
      throw Error(invalid)
    return { start, steps, kcal, metres: distance, standing, total: total || undefined }
  }
  const standing = view.getUint32(16, true)
  if (standing > 24) throw Error(invalid)
  // Unit variants are documented for both older models. Keep the step
  // counter when units are ambiguous and leave those fields blank.
  const energy = view.getUint32(12, true)
  const kcal =
    id === "D398" && energy <= 30000000 && energy >= 17 * steps && steps >= 10
      ? energy / 1000
      : undefined
  const metres = id === "D398" && distance <= 1500000 && distance <= steps * 5 ? distance : undefined
  return { start, steps, kcal, metres, standing: standing || undefined, total: undefined }
}
