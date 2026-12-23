import { profile, type Model } from "./models.ts"
import type { State } from "./settings.ts"
import type { Request } from "./protocol.ts"

export function positions(model: Model) {
  const p = profile(model)
  if (p.readOnly || p.speaker) return []
  if (model === "B181") return [5]
  return p.batteryIds.includes(6) ? [6] : [2, 3]
}

export function available(model: Model, state: State, position: number) {
  if (!positions(model).includes(position) || state.fit === "running") return false
  return (position === 5 ? [2, 3] : [position]).every((id) => {
    const cell = state.battery?.[id]
    return cell && !cell.charging && cell.percent > 0
  })
}

export function ring(position: number, on: boolean): Request {
  return [0xf002, position === 5 ? [+on] : [position, +on]]
}

export function ringState(data: Uint8Array, position: number) {
  if (!data[0] || data.length !== 1 + data[0] * 2) return
  const flags = new Map<number, boolean>()
  for (let i = 1; i < data.length; i += 2) {
    if (flags.has(data[i]) || data[i + 1] > 1) return
    flags.set(data[i], !!data[i + 1])
  }
  if (position === 5 && flags.has(2) && flags.has(3)) return flags.get(2) || flags.get(3)
  return flags.get(position)
}
