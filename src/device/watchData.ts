// Bluetooth SIG Heart Rate Measurement (0x2a37). Return no stale reading
// when the sensor reports loss of contact or contains incomplete RR fields.
export function heartRate(data: DataView | undefined) {
  if (!data || data.byteLength < 2) return
  const flags = data.getUint8(0)
  if (flags & 0xe0 || (flags & 6) === 4) return
  const length = (flags & 1 ? 3 : 2) + (flags & 8 ? 2 : 0)
  const rest = data.byteLength - length
  if (flags & 16 ? rest < 2 || rest % 2 !== 0 : rest !== 0) return
  const bpm = flags & 1 ? data.getUint16(1, true) : data.getUint8(1)
  if (bpm > 0 && bpm <= 300) return bpm
}

// Decoded D398 layouts. The live reader filters incompatible protocol versions.
export const recordNames = {
  activity: "Activité",
  sleep: "Sommeil",
  hr: "Fréquence cardiaque",
  rest: "Pouls au repos",
  oxygen: "Oxygène sanguin",
  stress: "Stress",
}
export type RecordKind = keyof typeof recordNames
export type SleepSession = {
  start: number
  end: number
  totals: number[]
  phases?: { start: number; seconds: number; stage: number }[]
}

export function records(kind: RecordKind, data: DataView) {
  const u32 = (i: number) => data.getUint32(i, true)
  const u16 = (i: number) => data.getUint16(i, true)
  const size = data.byteLength
  const validTime = (ts: number) => ts >= 1672531200 && ts < 4102444800
  if (size < 5 || size > 512000 || !validTime(u32(0))) throw Error()
  const start = u32(0)
  if (kind === "sleep") {
    if (size < 26 || (size - 18) % 8) throw Error()
    const end = u32(4)
    if (end <= start || end - start > 86400) throw Error()
    const totals = [0, 0, 0, 0]
    // Keep validating the entire session when only its summary will fit.
    const phases: SleepSession["phases"] = size <= 18 + 4096 * 8 ? [] : undefined
    let last = start
    for (let i = 18; i < size; i += 8) {
      const stage = u16(i + 6),
        seconds = u16(i + 4)
      if (stage < 1 || stage > 4 || !seconds || u32(i) < last || u32(i) + seconds > end) throw Error()
      last = u32(i) + seconds
      phases?.push({ start: u32(i), seconds, stage })
      totals[stage - 1] += seconds
    }
    if (totals.some((sum, i) => sum !== u16(8 + i * 2))) throw Error()
    return { kind, start, totals, end, phases } as const
  }
  const stride = kind === "activity" ? 32 : kind === "rest" ? 5 : 8
  if (size % stride) throw Error()
  let steps = 0,
    metres = 0,
    cal = 0,
    last = 0
  const values: number[] = []
  for (let i = 0; i < size; i += stride) {
    const ts = u32(i)
    if (!validTime(ts) || ts <= last) throw Error()
    last = ts
    if (kind === "activity") {
      for (let j = 16; j < 32; j += 4) if (u32(i + j)) throw Error()
      steps += u32(i + 4)
      metres += u32(i + 8)
      cal += u32(i + 12)
    } else {
      const value = kind === "rest" ? data.getUint8(i + 4) : u32(i + 4)
      if (value < 1 || value > (kind === "stress" ? 99 : kind === "oxygen" ? 100 : 255)) throw Error()
      values.push(value)
    }
  }
  if (kind === "activity") return { kind, start, end: last, steps, metres, kcal: cal / 1000 } as const
  return {
    kind,
    start,
    end: last,
    values,
    average: values.reduce((n, v) => n + v, 0) / values.length,
  } as const
}
