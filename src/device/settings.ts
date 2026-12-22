import { profile, type Model } from "./models.ts"
import type { Frame, Request } from "./protocol.ts"

export type Gesture = { side: number; common: number; type: number; action: number }
export type Battery = { percent: number; charging: boolean }
export type State = {
  battery?: Record<number, Battery>
  firmware?: string
  anc?: number
  eq?: number
  bass?: { enabled: boolean; level: number }
  spatialAudio?: boolean
  longPower?: boolean
  dual?: boolean
  latency?: boolean
  inEar?: boolean
  mic?: boolean
  walkie?: boolean
  gestures?: Gesture[]
  leds?: string[]
}
export function demo(model: Model): State {
  const p = profile(model)
  const cell = (percent: number) => ({ percent, charging: false })
  return {
    battery: Object.fromEntries(
      p.batteryIds.map((id) => [id, cell(id === 4 ? 65 : id === 2 ? 90 : 85)]),
    ),
    anc: p.anc ? 1 : undefined,
    eq: 0,
    bass: p.bassSteps ? { enabled: false, level: 0 } : undefined,
    spatialAudio: model === "B170" ? false : undefined,
    longPower: model === "B189" ? false : undefined,
    dual: p.dual ? false : undefined,
    latency: false,
    inEar: p.inEar ? true : undefined,
    mic: p.superMic ? true : undefined,
    walkie: p.superMic ? false : undefined,
    gestures: [2, 3, 4].flatMap((side) =>
      Object.entries(side === 4 ? p.caseSlots : p.slots).map(([type, list]) => ({
        side,
        common: 1,
        type: Number(type),
        action: list[0],
      })),
    ),
    leds: model === "B181" ? ["#ff0000", "#ffaa00", "#00ff00", "#ffffff", "#ffffff"] : undefined,
  }
}

export function queries(model: Model) {
  const p = profile(model)
  return [
    0xc007,
    0xc042,
    ...(p.anc ? [0xc01e] : []),
    p.eqRead,
    ...(model === "B170" ? [0xc04f] : []),
    ...(model === "B189" ? [0xc067] : []),
    ...(p.bassSteps ? [0xc04e] : []),
    0xc041,
    ...(p.inEar ? [0xc00e] : []),
    ...(p.dual ? [0xc027] : []),
    ...(Object.keys(p.slots).length || Object.keys(p.caseSlots).length ? [0xc018] : []),
    ...(p.superMic ? [0xc05e, 0xc060] : []),
    ...(model === "B181" ? [0xc017] : []),
  ]
}

export function decode({ command, data: d }: Frame, current: State, model?: Model): State {
  if (!d.length) return {}
  const flag = (v: number) => v === 0 || v === 1
  switch (command | 0x8000) {
    case 0xe001:
    case 0xc007: {
      if (d.length !== d[0] * 2 + 1) return {}
      const battery: Record<number, Battery> = {}
      for (let i = 1; i < d.length; i += 2) {
        const percent = d[i + 1] & 127
        if ([2, 3, 4, 6].includes(d[i]) && percent <= 100)
          battery[d[i]] = { percent, charging: !!(d[i + 1] & 128) }
      }
      return { battery }
    }
    case 0xc042:
      return { firmware: new TextDecoder().decode(d.slice(0, 64)).replace(/[^a-zA-Z0-9._-]/g, "") }
    case 0xe003:
    case 0xc01e: {
      let anc = current.anc
      for (let i = 0; i + 1 < d.length; i += 3) {
        const value = d[i + 1]
        if (d[i] === 1 && [0, 1, 2, 3, 4, 5, 7, 254].includes(value))
          anc = value === 254 ? 7 : value || 5
        if (d[i] === 2 && anc && anc <= 4 && value >= 1 && value <= 4) anc = value
      }
      return { anc }
    }
    case 0xc01f:
    case 0xc050:
      return { eq: d[0] }
    case 0xc04e: {
      const steps = model && profile(model).bassSteps
      if (!steps || d.length < 2 || !flag(d[0])) return {}
      const level = steps.indexOf(d[1]) + 1
      if (!level && d[1] !== 0) return {}
      return { bass: { enabled: d[0] === 1, level } }
    }
    case 0xc04f:
      return model === "B170" ? { spatialAudio: d[0] !== 0 || d[1] === 1 } : {}
    case 0xc067:
      return model === "B189" && flag(d[0]) ? { longPower: d[0] === 1 } : {}
    case 0xc041:
      return [1, 2].includes(d[0]) ? { latency: d[0] === 1 } : {}
    case 0xc00e:
      return flag(d[2]) ? { inEar: d[2] === 1 } : {}
    case 0xc027:
      return flag(d[0]) ? { dual: d[0] === 1 } : {}
    case 0xc05e:
      return flag(d[0]) ? { mic: d[0] === 1 } : {}
    case 0xc060:
      return flag(d[0]) ? { walkie: d[0] === 1 } : {}
    case 0xc018: {
      if (d.length !== 1 + 4 * d[0]) return {}
      const gestures: Gesture[] = []
      for (let i = 1; i < d.length; i += 4)
        gestures.push({ side: d[i], common: d[i + 1], type: d[i + 2], action: d[i + 3] })
      return { gestures }
    }
    case 0xc017: {
      if (d[0] !== 5 || d.length !== 21) return {}
      const leds: string[] = []
      for (let i = 1; i < 21; i += 4) {
        if (d[i] !== leds.length + 1) return {}
        leds.push(
          "#" + Array.from(d.slice(i + 1, i + 4), (x) => x.toString(16).padStart(2, "0")).join(""),
        )
      }
      return { leds }
    }
    default:
      return {}
  }
}

export function bassRestriction(model: Model, state: State) {
  if (model === "B170" && state.spatialAudio !== false)
    return state.spatialAudio
      ? "Désactivez l’audio spatial pour activer le Boost Bass."
      : "État de l’audio spatial inconnu."
  if (model === "B189" && state.longPower !== false)
    return state.longPower
      ? "Désactivez le mode longue autonomie pour activer le Boost Bass."
      : "État du mode longue autonomie inconnu."
}

export type Change = Partial<
  Omit<State, "battery" | "firmware" | "gestures" | "longPower" | "spatialAudio">
> & { gesture?: Gesture }
export function update(
  model: Model,
  state: State,
  change: Change,
): { write: Request; read: number; patch: State } {
  const p = profile(model)
  const { dual, anc, eq, bass, latency, inEar, mic, walkie, gesture: g, leds } = change
  function setting(write: Request, read: number, patch: State) {
    return { write, read, patch }
  }
  if (anc !== undefined && p.anc && state.anc !== undefined && [...p.levels, 5, 7].includes(anc))
    return setting([0xf00f, [1, anc, 0]], 0xc01e, { anc })
  if (eq !== undefined && state.eq !== undefined && p.presets[eq])
    return setting([p.eqWrite, [eq, 0]], p.eqRead, { eq })
  if (bass && state.bass && p.bassSteps) {
    const { enabled, level } = bass
    if (enabled && bassRestriction(model, state)) throw Error("Boost Bass indisponible")
    if (
      typeof enabled !== "boolean" ||
      !Number.isInteger(level) ||
      level < (enabled ? 1 : 0) ||
      level > p.bassSteps.length
    )
      throw Error("Niveau de basses invalide")
    // Three-position models use zero for off. Standard models retain the strength.
    const selected = !enabled && p.bassSteps.length === 2 ? 0 : level
    return setting([0xf051, [+enabled, p.bassSteps[selected - 1] ?? 0]], 0xc04e, {
      bass: { enabled, level: selected },
    })
  }
  if (latency !== undefined && state.latency !== undefined)
    return setting([0xf040, [latency ? 1 : 2, 0]], 0xc041, { latency })
  if (inEar !== undefined && p.inEar && state.inEar !== undefined)
    return setting([0xf004, [1, 1, +inEar]], 0xc00e, { inEar })
  if (p.dual && dual !== undefined && state.dual !== undefined)
    return setting([0xf01a, [+dual]], 0xc027, { dual })
  if (p.superMic && mic !== undefined && state.mic !== undefined)
    return setting([0xf05f, [+mic]], 0xc05e, { mic })
  if (p.superMic && walkie !== undefined && state.mic && state.walkie !== undefined)
    return setting([0xf061, [+walkie]], 0xc060, { walkie })
  if (
    g &&
    g.common === 1 &&
    [2, 3, 4].includes(g.side) &&
    (g.side === 4 ? p.caseSlots : p.slots)[g.type]?.includes(g.action)
  ) {
    const match = (row: Gesture) => row.side === g.side && row.type === g.type && row.common === g.common
    if (state.gestures?.some(match))
      return setting([0xf003, [1, g.side, g.common, g.type, g.action]], 0xc018, {
        gestures: state.gestures.map((row) => (match(row) ? g : row)),
      })
  }
  if (
    model === "B181" &&
    state.leds &&
    leds?.length === 5 &&
    leds.every((c) => /^#[\da-f]{6}$/i.test(c))
  ) {
    const rgb = leds.flatMap((c, i) => [i + 1, ...[1, 3, 5].map((k) => parseInt(c.slice(k, k + 2), 16))])
    return setting([0xf00d, [5, ...rgb]], 0xc017, { leds })
  }
  throw new Error("Cette commande n’est pas disponible pour cet appareil.")
}
