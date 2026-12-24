import { applyGestures, sameSlot, type GestureBatch } from "./gesturePlan.ts"
import {
  readSimple,
  simplePacket,
  demoSimple,
  decodeBands,
  dualWaveTotalGain,
  encodeBands,
  encodeFlexBands,
  neutralBands,
  neutralPrecision,
  type Band,
} from "./bands.ts"
import { audioOptions, nightTimer, readOption, writeOption, type OptionsState } from "./audioOptions.ts"
import { profile, versionAllows, stickNoiseReduction, type Model } from "./models.ts"
import type { Frame, Request } from "./protocol.ts"

export type Gesture = { side: number; common: number; type: number; action: number }
export type Battery = { percent: number; charging: boolean }
export const standbyMinutes = [30, 60, 120, 180, 240]
export const speakerBassSteps = [2, 4, 6, 8, 10]
export const hasStandby = (model: Model) => model === "B175" || model === "B186"
const hasMimi = (model?: Model) => model === "B155" || model === "B171"
const validIntensity = (n: number | undefined) =>
  n !== undefined && Number.isInteger(n) && n >= 0 && n <= 100
export type State = OptionsState & {
  battery?: Record<number, Battery>
  firmware?: string
  caseVersion?: { box: string; mcu?: string } | null
  reportedModel?: string
  colorId?: number
  features?: number
  anc?: number
  lastAnc?: number
  eq?: number
  lastPreset?: number
  diracBytes?: 1 | 2
  memoRequest?: { kind: "start" | "stop"; at: number }
  finder?: { position?: number; message: string }
  fit?: "running" | "timeout" | number[]
  bands?: Band[]
  precisionBands?: Band[]
  gains?: number[]
  filters?: number[]
  standby?: { selector: number; minutes: number } | null
  nightMinutes?: number | null
  speakerBass?: { enabled: boolean; strength: number }
  speakerGroup?: {
    mode: "single" | "stereo" | "party"
    peerBattery?: number
    channel?: "left" | "right"
  }
  auracast?: boolean
  audiodoScene?: number
  mimiIntensity?: number
  bass?: { enabled: boolean; level: number }
  dual?: boolean
  latency?: boolean
  inEar?: boolean
  mic?: boolean
  walkie?: boolean
  gestures?: Gesture[]
  magicEvent?: { action: number; at: number }
  leds?: string[]
}
export function demo(model: Model): State {
  const firmware =
    model === "B157"
      ? "1.0.2.0"
      : model === "B174"
        ? "1.0.1.27"
        : model === "B189"
          ? "1.0.1.84"
          : undefined
  const p = profile(model, firmware)
  const cell = (percent: number) => ({ percent, charging: false })
  if (p.readOnly) return { battery: Object.fromEntries(p.batteryIds.map((id) => [id, cell(80)])) }
  return {
    battery: Object.fromEntries(
      p.batteryIds.map((id) => [id, cell(id === 4 ? 65 : id === 2 ? 90 : 85)]),
    ),
    ...(firmware ? { firmware } : {}),
    anc: p.anc ? 1 : undefined,
    eq: p.presetIds[0],
    ...(p.customMode ? demoSimple() : {}),
    bands: audioOptions(model).some((o) => o.key === "advanced") ? neutralBands() : undefined,
    ...(hasStandby(model) ? { standby: { selector: 1, minutes: 30 } } : {}),
    ...(p.speaker
      ? {
          nightMinutes: 0,
          speakerBass: { enabled: false, strength: 6 },
          speakerGroup: { mode: "single" as const },
        }
      : {}),
    ...(hasMimi(model) ? { mimiIntensity: 50 } : {}),
    ...(model === "B192" ? { auracast: false, precisionBands: neutralPrecision() } : {}),
    bass: p.bassSteps ? { enabled: false, level: 0 } : undefined,
    ...Object.fromEntries(audioOptions(model, firmware).map((o) => [o.key, 0])),
    dual: p.dual ? false : undefined,
    latency: false,
    inEar: p.inEar ? true : undefined,
    mic: p.superMic ? true : undefined,
    walkie: p.superMic ? false : undefined,
    gestures: p.controls.flatMap(({ side, button, slots }) =>
      Object.entries(slots).map(([type, list]) => ({
        side,
        common: button,
        type: Number(type),
        action: list[0],
      })),
    ),
    leds: model === "B181" ? ["#ff0000", "#ffaa00", "#00ff00", "#ffffff", "#ffffff"] : undefined,
  }
}

export function queries(model: Model, firmware?: string) {
  const p = profile(model)
  if (p.readOnly) return [0xc007, 0xc042]
  return [
    0xc007,
    0xc042,
    ...(p.anc ? [0xc01e] : []),
    ...(p.speaker ? [0xc045] : []),
    p.eqRead,

    ...(p.bassSteps || p.speaker ? [0xc04e] : []),
    0xc041,
    ...(p.inEar ? [0xc00e] : []),
    ...(p.dual ? [0xc027] : []),
    ...(p.controls.length ? [0xc018] : []),
    ...(p.superMic ? [0xc05e, 0xc060] : []),
    ...(hasStandby(model) ? [0xc011] : []),
    ...(model === "B181" ? [0xc017] : []),
    ...audioOptions(model, firmware).map((o) => o.read),
    ...(hasMimi(model) ? [0xc023] : []),
    ...(model === "B192" ? [0xc06b] : []),
    0xc01c,
    0xc00c,
    0xc00d,
  ]
}

export function decode({ command, data: d }: Frame, current: State, model?: Model): State {
  if (!d.length) return {}
  const flag = (v: number) => v === 0 || v === 1
  switch (command | 0x8000) {
    case 0xe018:
      if (
        (model !== "B173" && model !== "B190") ||
        d.length !== 2 ||
        !flag(d[0]) ||
        ![1, 2].includes(d[1])
      )
        return {}
      return { memoRequest: { kind: d[1] === 1 ? "start" : "stop", at: Date.now() } }
    case 0xe001:
    case 0xc007: {
      if (d.length !== d[0] * 2 + 1) return {}
      const battery: Record<number, Battery> = {}
      for (let i = 1; i < d.length; i += 2) {
        const percent = d[i + 1] & 127
        if ([2, 3, 4, 6, 7].includes(d[i]) && percent <= 100)
          battery[d[i]] = { percent, charging: !!(d[i + 1] & 128) }
      }
      return { battery }
    }
    case 0xc011:
      if (!model || !hasStandby(model)) return {}
      return {
        standby:
          d.length === 3 && flag(d[0]) && d[2] === 0 && standbyMinutes.includes(d[1])
            ? { selector: d[0], minutes: d[1] }
            : null,
      }
    case 0xe026:
    case 0xc045: {
      if (!model || !profile(model).speaker) return {}
      const mode = (["single", "stereo", "party"] as const)[d[0]]
      if (!mode) return {}
      // Keep only group status. Bytes 3–8 can identify another speaker.
      if (mode !== "stereo" || d.length < 9) return { speakerGroup: { mode } }
      const percent = d[2] & 127
      return {
        speakerGroup: {
          mode,
          channel: (d[1] & 1) === 0 ? "left" : "right",
          ...(percent >= 1 && percent <= 100 ? { peerBattery: percent } : {}),
        },
      }
    }
    case 0xc06b:
      // The address and optional name of the broadcast source remain private.
      if (model !== "B192" || !flag(d[0])) return {}
      if (!d[0]) return { auracast: false }
      return d.length >= 8 && d[7] <= d.length - 8 ? { auracast: true } : {}
    case 0xc023: {
      if (!hasMimi(model) || d.length !== 4) return {}
      const level = new DataView(d.buffer, d.byteOffset, 4).getFloat32(0, true)
      return level >= 0 && level <= 1 ? { mimiIntensity: Math.round(level * 100) } : {}
    }
    case 0xc072: {
      if (!model || !profile(model).speaker || !flag(d[0]) || !(d.length === 1 || d.length === 3))
        return {}
      return { night: d[0], nightMinutes: d.length === 3 ? d[1] + 256 * d[2] : null }
    }
    case 0xc01c: {
      if (d.length !== 2 && d.length !== 3) return {}
      const code = Array.from(d)
        .reverse()
        .map((v) => v.toString(16).padStart(2, "0"))
        .join("")
        .toUpperCase()
      return { reportedModel: code }
    }
    case 0xc00c:
      return d.length === 1 && d[0] !== 0 ? { colorId: d[0] } : {}
    case 0xc00d:
      return d.length <= 4 ? { features: d.reduceRight((sum, n) => sum * 256 + n, 0) } : {}
    case 0xc05c: {
      if (model !== "B173") return {}
      // Ear (3) returns one version tuple, optionally followed by the case MCU.
      if (
        (d.length !== 4 && d.length !== 8) ||
        d.subarray(0, 4).every((v) => v === 0) ||
        d.includes(255)
      )
        return { caseVersion: null }
      const box = d.subarray(0, 4).join(".")
      const mcu = d.subarray(4)
      return { caseVersion: mcu.some(Boolean) ? { box, mcu: mcu.join(".") } : { box } }
    }
    case 0xc042: {
      const version = new TextDecoder().decode(d.slice(0, 64)).replace(/\0+$/, "")
      if (model === "B157" && !stickNoiseReduction(version)) {
        const firmware = version.replace(/[^a-zA-Z0-9._-]/g, "_")
        return {
          firmware,
          anc: undefined,
          ...(!versionAllows(model, firmware, "advanced")
            ? { advanced: undefined, bands: undefined }
            : {}),
        }
      }
      const firmware = version.replace(/[^a-zA-Z0-9._-]/g, "")
      const patch: State = { firmware }
      if (model) {
        for (const key of ["dual", "advanced", "soundProfile", "moreVolume"] as const) {
          if (!versionAllows(model, firmware, key)) patch[key] = undefined
        }
        if (!versionAllows(model, firmware, "advanced")) patch.bands = undefined
        if (model === "B174" && !versionAllows(model, firmware, "adapterVolume"))
          patch.adapterVolume = undefined
      }
      return patch
    }
    case 0xe003:
    case 0xc01e: {
      // Type 2 selects the level to restore. Only type 1 confirms the current mode.
      if (d.length % 3 !== 0 || (model === "B157" && !stickNoiseReduction(current.firmware))) return {}
      const patch: State = {}
      for (let i = 0; i < d.length; i += 3) {
        const value = d[i + 1] === 253 ? 4 : d[i + 1]
        if (d[i] === 2 && value >= 1 && value <= 4) patch.lastAnc = value
        if (d[i] !== 1) continue
        const anc = value === 254 ? 7 : value || 5
        if (model === "B157" && ![1, 5].includes(anc)) return {}
        if ([1, 2, 3, 4, 5, 7].includes(anc)) patch.anc = anc
      }
      return patch
    }
    case 0xc01f:
      return model && profile(model).eqRead !== 0xc01f ? {} : { eq: d[0] }
    case 0xc050:
      if (d[0] > 8 || (model && profile(model).eqRead !== 0xc050)) return {}
      // Flutter uses one byte, the Android helper uses a little-endian short.
      if (d.length === 1) return { eq: d[0], diracBytes: 1 }
      if (d.length === 2 && d[1] === 0) return { eq: d[0], diracBytes: 2 }
      return {}
    case 0xe00d:
      return model &&
        profile(model).fitTest &&
        current.fit === "running" &&
        d.length === 2 &&
        d.every((n) => n < 3)
        ? { fit: [...d] }
        : {}
    case 0xe029:
      // Audiodo spatial status and scene on Headphone (1) Pro. Status maps
      // directly onto the three read-only modes in audioOptions.
      if (model !== "B192" || d.length !== 2 || d[0] > 2 || d[1] > 5) return {}
      if (d[0] && (d[1] === 0 || current.studio === 1)) return {}
      return { spatial: d[0], audiodoScene: d[0] ? d[1] : undefined }
    case 0xe01c:
    case 0xc068:
    case 0xc04f: {
      if (!model) return {}
      const code = command | 0x8000
      const patch = readOption(model, code === 0xe01c ? 0xc068 : code, d, current.firmware)
      const changed = patch.spatial !== undefined && patch.spatial !== current.spatial
      if (current.audiodoScene && (patch.studio === 1 || changed))
        return { ...patch, audiodoScene: undefined }
      return patch
    }
    case 0xc044:
      return model && profile(model).customMode ? (readSimple(d) ?? {}) : {}
    case 0xc06d: {
      if (model !== "B192" || current.precision !== 1) return {}
      const precisionBands = decodeBands(d, "precision")
      return precisionBands ? { precisionBands } : {}
    }
    case 0xc04d: {
      if (
        !model ||
        !versionAllows(model, current.firmware, "advanced") ||
        !audioOptions(model).some((o) => o.key === "advanced")
      )
        return {}
      if (model === "B192" && current.advanced !== 1) return {}
      const bands = decodeBands(d, model === "B192" ? "main" : "fixed")
      return bands ? { bands } : {}
    }
    case 0xc04e: {
      if (model && profile(model).speaker)
        return d.length === 2 && flag(d[0]) && d[1] <= 10
          ? { speakerBass: { enabled: !!d[0], strength: d[1] } }
          : {}
      const steps = model && profile(model).bassSteps
      if (!steps || d.length < 2 || !flag(d[0])) return {}
      const level = steps.indexOf(d[1]) + 1
      if (!level && d[1] !== 0) return {}
      return { bass: { enabled: d[0] === 1, level } }
    }
    case 0xc041:
      return [1, 2].includes(d[0]) ? { latency: d[0] === 1 } : {}
    case 0xc00e:
      return flag(d[2]) ? { inEar: d[2] === 1 } : {}
    case 0xc027:
      if (model && !profile(model, current.firmware).dual) return {}
      return flag(d[0]) ? { dual: d[0] === 1 } : {}
    case 0xc05e:
      return flag(d[0]) ? { mic: d[0] === 1 } : {}
    case 0xc060:
      return flag(d[0]) ? { walkie: d[0] === 1 } : {}
    case 0xe014:
      // ConnectViewModel handles action 31. Ignore other events rather than
      // guessing a button or launching a service when the user has not asked.
      if (model && profile(model, current.firmware).controls.length && d.length === 1 && d[0] === 31)
        return { magicEvent: { action: d[0], at: Date.now() } }
      return {}
    case 0xc018: {
      if (d.length !== 1 + 4 * d[0]) return {}
      const gestures: Gesture[] = []
      for (let i = 1; i < d.length; i += 4) {
        const row = { side: d[i], common: d[i + 1], type: d[i + 2], action: d[i + 3] }
        if (gestures.some((g) => sameSlot(g, row))) return {}
        gestures.push(row)
      }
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
      if (!model) return {}
      const values = readOption(model, command | 0x8000, d, current.firmware)
      return Object.keys(values).every((key) => versionAllows(model, current.firmware, key))
        ? values
        : {}
  }
}

export function dualRestriction(state: State) {
  if (state.auracast) return "Indisponible pendant une diffusion Auracast"
  if (state.speakerGroup && state.speakerGroup.mode !== "single") return "Indisponible en groupe"
}

export function bassRestriction(model: Model, state: State) {
  if (model === "B189" && state.moreVolume)
    return "Désactivez le volume renforcé pour activer le Boost Bass."
  if (model === "B170" && state.spatial !== 0)
    return state.spatial
      ? "Désactivez l’audio spatial pour activer le Boost Bass."
      : "État de l’audio spatial inconnu."
  if (model === "B189" && state.endurance !== 0)
    return state.endurance
      ? "Désactivez le mode longue autonomie pour activer le Boost Bass."
      : "État du mode longue autonomie inconnu."
}

export type Change = Partial<
  Omit<
    State,
    | "battery"
    | "firmware"
    | "caseVersion"
    | "gestures"
    | "magicEvent"
    | "diracBytes"
    | "studio"
    | "precisionBands"
    | "standby"
    | "nightMinutes"
    | "finder"
    | "speakerBass"
    | "speakerGroup"
    | "auracast"
    | "audiodoScene"
    | "fit"
    | "reportedModel"
    | "colorId"
    | "features"
    | "filters"
    | "lastAnc"
    | "lastPreset"
  >
> & {
  gesture?: Gesture
  gestureBatch?: GestureBatch
  flexEq?: { bands: Band[]; precision?: Band[] }
  speakerBoost?: boolean
  speakerLevel?: number
  standbyDelay?: number
  nightDelay?: number
}
export function update(
  model: Model,
  state: State,
  change: Change,
): {
  write: Request
  read: number
  patch: State
  extra?: { write: Request; read: number; key: keyof State }
} {
  const p = profile(model, state.firmware)
  if (
    p.readOnly ||
    Object.keys(change).some(
      (k) => !versionAllows(model, state.firmware, k === "bands" || k === "flexEq" ? "advanced" : k),
    )
  )
    throw Error("Profil en lecture seule")
  if (change.dual !== undefined && dualRestriction(state)) throw Error("Double connexion indisponible")
  if (
    state.speakerGroup?.mode === "party" &&
    (change.speakerBoost !== undefined ||
      change.speakerLevel !== undefined ||
      change.eq !== undefined ||
      change.gains ||
      change.gesture ||
      change.gestureBatch)
  )
    throw Error("Réglage indisponible en mode fête")
  if (change.mimiIntensity !== undefined) {
    if (
      !hasMimi(model) ||
      state.soundProfile !== 1 ||
      !validIntensity(state.mimiIntensity) ||
      !validIntensity(change.mimiIntensity)
    )
      throw Error("Intensité Mimi indisponible")
    const data = new Uint8Array(4)
    new DataView(data.buffer).setFloat32(0, change.mimiIntensity / 100, true)
    return {
      read: 0xc023,
      write: [0xf016, [...data]],
      patch: { mimiIntensity: change.mimiIntensity },
    }
  }
  if (change.nightDelay !== undefined) return nightTimer(model, state, change.nightDelay)
  if (change.standbyDelay !== undefined) {
    const previous = state.standby,
      minutes = change.standbyDelay
    if (
      !hasStandby(model) ||
      !previous ||
      ![0, 1].includes(previous.selector) ||
      !standbyMinutes.includes(previous.minutes) ||
      !standbyMinutes.includes(minutes)
    )
      throw Error("Délai de veille non reconnu.")
    return {
      read: 0xc011,
      write: [0xf00b, [previous.selector, minutes, 0]],
      patch: { standby: { selector: previous.selector, minutes } },
    }
  }
  if (change.speakerBoost !== undefined || change.speakerLevel !== undefined) {
    const value = state.speakerBass
    const level = change.speakerLevel
    const enabled = level === undefined ? change.speakerBoost : value?.enabled
    if (
      !p.speaker ||
      !value ||
      !Number.isInteger(value.strength) ||
      value.strength < 1 ||
      value.strength > 10 ||
      typeof enabled !== "boolean" ||
      (level !== undefined &&
        (!enabled ||
          change.speakerBoost !== undefined ||
          !Number.isInteger(level) ||
          !speakerBassSteps[level - 1])) ||
      (enabled && (state.spatial !== 0 || state.night !== 0))
    )
      throw Error("Boost Bass indisponible")
    const strength = level === undefined ? value.strength : speakerBassSteps[level - 1]
    return {
      read: 0xc04e,
      write: [0xf051, [+enabled, strength]],
      patch: { speakerBass: { enabled, strength } },
    }
  }
  if (
    (change.eq !== undefined || change.gains) &&
    (state.moreVolume || state.night || (p.speaker && (state.spatial !== 0 || state.night !== 0)))
  )
    throw Error("Mode audio incompatible")
  if (
    change.gains &&
    state.filters &&
    state.gains &&
    p.customMode &&
    state.eq === p.customMode &&
    !state.studio &&
    !state.advanced &&
    !state.endurance &&
    state.leakage !== 2
  ) {
    const packet = simplePacket(state.filters, change.gains)
    return { write: [0xf041, [...packet]], read: 0xc044, patch: { gains: readSimple(packet)!.gains } }
  }
  if (
    change.flexEq &&
    model === "B192" &&
    state.advanced === 1 &&
    !state.studio &&
    !state.spatial &&
    !state.detail
  ) {
    const { bands, precision } = change.flexEq
    const sendPrecision = !!(precision?.length && state.precision === 1)
    const total = dualWaveTotalGain(bands, sendPrecision ? precision : [], state.firmware)
    const mainBytes = encodeFlexBands(bands, total, "main")
    const decodedMain = decodeBands(mainBytes, "main")!
    if (!sendPrecision) {
      return {
        write: [0xf050, [...mainBytes]],
        read: 0xc04d,
        patch: { bands: decodedMain },
      }
    }
    const precisionBytes = encodeFlexBands(precision!, total, "precision")
    const decodedPrecision = decodeBands(precisionBytes, "precision")!
    return {
      write: [0xf050, [...mainBytes]],
      read: 0xc04d,
      patch: { bands: decodedMain, precisionBands: decodedPrecision },
      extra: {
        write: [0xf06d, [...precisionBytes]],
        read: 0xc06d,
        key: "precisionBands",
      },
    }
  }
  if (
    change.bands &&
    model !== "B192" &&
    state.advanced === 1 &&
    state.bands &&
    audioOptions(model).some((o) => o.key === "advanced" && o.write)
  ) {
    const bytes = encodeBands(change.bands)
    return { write: [0xf050, [...bytes]], read: 0xc04d, patch: { bands: decodeBands(bytes) } }
  }
  const option = writeOption(model, state, change)
  if (option) return option
  const { dual, anc, eq, bass, latency, inEar, mic, walkie, gesture: g, leds } = change
  function setting(write: Request, read: number, patch: State) {
    return { write, read, patch }
  }
  if ((state.studio && (anc === 7 || eq !== undefined)) || (state.advanced && eq !== undefined))
    throw Error("Mode audio incompatible")
  if (
    anc !== undefined &&
    p.anc &&
    state.anc !== undefined &&
    (p.levels.includes(anc) || anc === 5 || (anc === 7 && p.passThrough))
  )
    return setting([0xf00f, [1, anc, 0]], 0xc01e, { anc })
  if (
    eq !== undefined &&
    state.eq !== undefined &&
    !state.endurance &&
    state.leakage !== 2 &&
    (p.presetIds.includes(eq) || p.customMode === eq)
  )
    return setting(
      [p.eqWrite, p.eqWrite === 0xf01d && state.diracBytes === 1 ? [eq] : [eq, 0]],
      p.eqRead,
      { eq },
    )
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
  if (change.gestureBatch) {
    const { payload, gestures } = applyGestures(
      model,
      state.firmware,
      state.gestures,
      change.gestureBatch,
    )
    return setting([0xf003, payload], 0xc018, { gestures })
  }
  if (
    g &&
    p.controls.some(
      (c) => c.side === g.side && c.button === g.common && c.slots[g.type]?.includes(g.action),
    )
  ) {
    const match = (row: Gesture) => sameSlot(row, g)
    if (state.gestures?.filter(match).length === 1)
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
