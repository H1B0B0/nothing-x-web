import { versionAllows, type Model } from "./models.ts"
import type { Request } from "./protocol.ts"

// Match the options advertised by Nothing X to the wire values shared with Ear (web).
// A profile is a candidate. Only a valid read from the device unlocks its control.
type Choice = { label: string; data: number[] }
const toggle: Choice[] = [
  { label: "Désactivé", data: [0] },
  { label: "Activé", data: [1] },
]
const spatial = {
  off: { label: "Désactivé", data: [0, 0] },
  fixed: { label: "Fixe", data: [1, 0] },
  tracked: { label: "Suivi de tête", data: [1, 1] },
  concert: { label: "Concert", data: [2, 0] },
  theatre: { label: "Cinéma", data: [3, 0] },
}
const codec = [
  { label: "AAC", data: [0] },
  { label: "LHDC", data: [1] },
  { label: "LDAC", data: [2] },
]
// The speaker timer is expressed in minutes. The app allows half an hour
// and whole hours through twelve, with zero meaning no automatic stop.
export const nightDelays = [0, 30, ...Array.from({ length: 12 }, (_, i) => (i + 1) * 60)]
function option(
  key: OptionKey,
  label: string,
  read: number,
  write: number,
  choices: Choice[] = toggle,
  restart = false,
) {
  return { key, label, read, write, choices, restart }
}
export type OptionKey =
  | "spatial"
  | "codec"
  | "voice"
  | "transparency"
  | "ancProfile"
  | "soundProfile"
  | "leakage"
  | "endurance"
  | "moreVolume"
  | "adapterVolume"
  | "advanced"
  | "studio"
  | "detail"
  | "precision"
  | "night"
export type OptionsState = Partial<Record<OptionKey, number>>
export type AudioOption = ReturnType<typeof option>
export function audioOptions(model: Model, firmware?: string) {
  const options: AudioOption[] = []
  if (model === "B174" && versionAllows(model, firmware, "adapterVolume"))
    options.push(option("adapterVolume", "Volume adaptatif", 0xc061, 0xf063))
  if (
    [
      "B193",
      "B164",
      "B172",
      "B195",
      "B179",
      "B197",
      "B184",
      "B173",
      "B170",
      "B175",
      "B186",
      "B190",
      "B189",
    ].includes(model)
  ) {
    const modes =
      model === "B170"
        ? [spatial.off, spatial.fixed, spatial.tracked]
        : model === "B175" || model === "B186"
          ? [spatial.off, spatial.concert, spatial.theatre]
          : [spatial.off, spatial.fixed]
    options.push(option("spatial", "Audio spatial", 0xc04f, 0xf052, modes))
  }
  if (["B157", "B155", "B171", "B174", "B170", "B186", "B173", "B190"].includes(model))
    options.push(option("advanced", "Égaliseur avancé", 0xc04c, 0xf04f))
  if (model === "B173") {
    options.push(option("transparency", "Transparence en appel", 0xc05f, 0xf060))
    options.push(
      option("voice", "Son du Super Mic", 0xc064, 0xf065, [
        { label: "Naturel", data: [0] },
        { label: "Voix isolée", data: [1] },
      ]),
    )
  }
  if (model === "B155") options.push(option("ancProfile", "Réduction personnalisée", 0xc020, 0xf011))
  if (["B155", "B171"].includes(model))
    options.push(option("soundProfile", "Profil auditif Mimi", 0xc022, 0xf015))
  if (["B170", "B175", "B184", "B173", "B192"].includes(model))
    options.push(option("soundProfile", "Profil auditif Audiodo", 0xc05a, 0xf05c))
  if (model === "B189") {
    options.push(
      option("leakage", "Limiter les fuites sonores", 0xc071, 0xf075, [
        { label: "Désactivé", data: [0] },
        { label: "Appels", data: [1] },
        { label: "Audio et appels", data: [2] },
      ]),
    )
    options.push(option("endurance", "Longue autonomie", 0xc067, 0xf068, toggle, true))
    options.push(option("moreVolume", "Volume renforcé", 0xc078, 0xf07e))
  }
  if (model === "B192") {
    // The main and precision EQs share gain compensation and are written together via flexEq.
    options.push(
      option("studio", "Mode studio · Flat EQ", 0xc068, 0),
      option("detail", "Renforcement des détails", 0xc069, 0xf069, [
        { label: "Désactivé", data: [0, 1] },
        { label: "Faible", data: [1, 0] },
        { label: "Moyen", data: [1, 1] },
        { label: "Élevé", data: [1, 2] },
      ]),
      option("advanced", "Égaliseur principal", 0xc04c, 0xf04f),
      option("precision", "Égaliseur de précision", 0xc06c, 0xf06c),
      option("spatial", "Audio spatial", 0xc04f, 0xf052, [spatial.off, spatial.fixed, spatial.tracked]),
    )
  }
  if (model === "E494" || model === "E495") {
    options.push(
      option("night", "Mode nuit", 0xc072, 0xf076),
      option("spatial", "Audio virtuel", 0xc04f, 0xf052, [spatial.off, spatial.fixed]),
    )
  }
  if (
    [
      "B155",
      "B171",
      "B162",
      "B172",
      "B170",
      "B175",
      "B184",
      "B173",
      "B186",
      "B189",
      "B190",
      "B192",
    ].includes(model)
  )
    options.push(
      option(
        "codec",
        "Codec préféré",
        0xc029,
        0xf01c,
        model === "B171" ? codec : model === "B155" ? codec.slice(0, 2) : [codec[0], codec[2]],
        true,
      ),
    )
  return options
}

export function readOption(
  model: Model,
  command: number,
  data: Uint8Array,
  firmware?: string,
): OptionsState {
  const match = audioOptions(model, firmware).find((o) => o.read === command)
  if (!match || !data.length) return {}
  if ((match.key === "moreVolume" || match.key === "adapterVolume") && data.length !== 1) return {}
  if (match.key === "spatial" && data.length > 2) return {}
  if (match.key === "detail") {
    if (data.length !== 2 || data[0] > 1 || data[1] > 2) return {}
    return { detail: data[0] === 0 ? 0 : data[1] + 1 }
  }
  if (match.key === "night" && data.length !== 1 && data.length !== 3) return {}
  // A legacy one-byte spatial status denotes the fixed mode.
  const value = match.choices.findIndex((c) => c.data.every((byte, i) => (data[i] ?? 0) === byte))
  return value < 0 ? {} : { [match.key]: value }
}

type Current = OptionsState & {
  firmware?: string
  eq?: number
  nightMinutes?: number | null
  speakerGroup?: { mode: string }
  speakerBass?: { enabled: boolean }
  bass?: { enabled: boolean }
  mic?: boolean
}
export function blocked(model: Model, state: Current, key: OptionKey, choice: number) {
  if (
    model === "B192" &&
    state.studio &&
    ["soundProfile", "detail", "advanced", "precision", "spatial"].includes(key)
  )
    return "Désactivez Flat EQ avec le sélecteur de l’oreillette gauche."
  if (
    key === "detail" &&
    choice > 0 &&
    (state.studio !== 0 || state.advanced !== 0 || state.spatial !== 0)
  )
    return "Vérifiez que le mode studio, l’égaliseur principal et l’audio spatial sont désactivés."
  if (key === "voice" && !state.mic) return "Activez d’abord le Super Mic."
  if (key === "codec" && model === "B189" && state.endurance !== 0)
    return "Vérifiez le mode longue autonomie."
  if (key === "night") {
    if (
      state.nightMinutes == null ||
      !Number.isInteger(state.nightMinutes) ||
      state.nightMinutes < 0 ||
      state.nightMinutes > 720
    )
      return "Durée du mode nuit non communiquée ou inconnue."
    if (choice && (state.spatial !== 0 || state.speakerBass?.enabled !== false))
      return "Vérifiez que l’audio spatial et le Boost Bass sont désactivés."
  }
  if (!choice) return
  if ((model === "E494" || model === "E495") && (key === "night" || key === "spatial")) {
    if (state.speakerGroup?.mode === "party") return "Quittez le mode fête sur l’enceinte."
    if (state.eq !== 0) return "Choisissez le préréglage Équilibré."
    if (key === "spatial" && (state.night !== 0 || state.speakerBass?.enabled !== false))
      return "Désactivez le mode nuit et le Boost Bass."
  }
  if (model === "B189") {
    if (key === "leakage" && (state.moreVolume || (choice === 2 && state.spatial !== 0)))
      return "Désactivez le volume renforcé et l’audio spatial."
    if (key === "moreVolume" && state.leakage !== 0)
      return "Désactivez la limitation des fuites sonores."
    if (key === "spatial" && state.leakage === 2)
      return "Désactivez la limitation des fuites sur tout l’audio."
    if (key === "moreVolume" && !/^\d+\.\d+\.\d+\.\d+$/.test(state.firmware ?? ""))
      return "Version de l’appareil inconnue."
    if (
      key === "moreVolume" &&
      (state.spatial !== 0 ||
        state.endurance !== 0 ||
        state.bass?.enabled !== false ||
        state.eq === undefined ||
        ![1, 2, 3, 4, 5].includes(state.eq))
    )
      return "Désactivez l’audio spatial, la longue autonomie et le Boost Bass, puis choisissez un préréglage."
    if (state.moreVolume && (key === "spatial" || key === "endurance"))
      return "Désactivez le volume renforcé."
  }
  if (key === "spatial") {
    if (model === "B170" && state.bass?.enabled !== false)
      return "Vérifiez que le Boost Bass est désactivé."
    if (model === "B189" && state.endurance !== 0)
      return "Vérifiez que le mode longue autonomie est désactivé."
    if (["B173", "B170", "B190", "B192"].includes(model) && state.advanced !== 0)
      return model === "B192"
        ? "Vérifiez que l’égaliseur principal est désactivé."
        : "Vérifiez que l’égaliseur avancé est désactivé."
    if (model === "B192" && state.detail !== 0)
      return "Vérifiez que le renforcement des détails est désactivé."
  }
  if (key === "advanced" && ["B173", "B170", "B190", "B192"].includes(model) && state.spatial !== 0)
    return "Vérifiez que l’audio spatial est désactivé."
  if (key === "advanced" && model === "B192" && state.detail !== 0)
    return "Vérifiez que le renforcement des détails est désactivé."
  if (key === "endurance" && (state.bass?.enabled !== false || state.spatial !== 0 || state.codec !== 0))
    return "Désactivez le Boost Bass et l’audio spatial, puis choisissez AAC."
}

export function nightTimer(model: Model, state: Current, minutes: number) {
  if (
    (model !== "E494" && model !== "E495") ||
    state.night !== 1 ||
    !nightDelays.includes(minutes) ||
    blocked(model, state, "night", 1)
  )
    throw Error("Minuterie du mode nuit indisponible")
  return {
    write: [0xf076, [1, minutes & 255, minutes >>> 8]] as Request,
    read: 0xc072,
    patch: { nightMinutes: minutes, night: 1 },
  }
}

export function writeOption(model: Model, state: Current, change: OptionsState) {
  const option = audioOptions(model, state.firmware).find((o) => change[o.key] !== undefined)
  if (!option) return
  const { key, write, read, choices } = option
  const next = change[key]!
  if (
    !write ||
    state[key] === undefined ||
    !Number.isInteger(next) ||
    !choices[next] ||
    blocked(model, state, key, next)
  )
    throw Error("Réglage audio indisponible")
  if (key === "night") {
    const minutes = next === 0 ? 0 : state.nightMinutes!
    return {
      write: [write, [next, minutes & 255, minutes >>> 8]] as Request,
      read,
      patch: { night: next, nightMinutes: minutes },
    }
  }
  const data = key === "advanced" ? [next, 0] : choices[next].data
  return { write: [write, data] as Request, read, patch: { [key]: next } }
}
