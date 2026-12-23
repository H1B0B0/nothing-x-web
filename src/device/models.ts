import { equalizer } from "./presets.ts"
export const devices = {
  B173: "Ear (3)",
  B155: "Ear (2)",
  B181: "Ear (1)",
  B171: "Ear",
  B162: "Ear (a)",
  B190: "Ear (3a)",
  B157: "Ear (stick)",
  B174: "Ear (open)",
  B168: "CMF Buds",
  B163: "CMF Buds Pro",
  B172: "CMF Buds Pro 2",
  B195: "CMF Buds Pro 2",
  B179: "CMF Buds 2",
  B197: "CMF Buds 2",
  B184: "CMF Buds 2 Plus",
  B185: "CMF Buds 2a",
  B189: "CMF Clip Pro",
  B164: "CMF Neckband Pro",
  B175: "CMF Headphone Pro",
  B170: "Headphone (1)",
  B186: "Headphone (a)",
  B192: "Headphone (1) Pro",
  B193: "CMF Buds Neo",
  B191: "Ear (note)",
  E494: "CMF Speaker S",
  E495: "CMF Speaker M",
}
export type Model = keyof typeof devices
// Revisions with the same commercial name share one card. Keep their exact
// codes for Fast Pair and direct model searches.
const modelIds = Object.keys(devices) as Model[]
export const catalogue = Array.from(new Set(Object.values(devices)), (name) => ({
  name,
  models: modelIds.filter((id) => devices[id] === name),
}))

export const batteryLabels: Record<number, string> = {
  2: "Gauche",
  3: "Droite",
  4: "Boîtier",
  6: "Batterie",
  7: "Batterie",
}
export const strengths: Record<number, string> = { 3: "Faible", 2: "Moyen", 1: "Élevé", 4: "Adaptatif" }
export const actions: Record<number, string> = {
  1: "Aucune action",
  2: "Lecture / Pause",
  8: "Piste précédente",
  9: "Piste suivante",
  10: "Contrôle du bruit",
  3: "Répondre à un appel",
  25: "Répondre et basculer le micro en appel",
  26: "Raccrocher ou refuser",
  11: "Assistant vocal",
  18: "Volume +",
  19: "Volume −",
  20: "Réduction ↔ Arrêt",
  21: "Transparence ↔ Arrêt",
  22: "Réduction ↔ Transparence",
  24: "Déclencheur photo",
  27: "Audio spatial",
  28: "Boost Bass",
  34: "Préréglage EQ",
  35: "Ultra Bass",
  36: "Renforcement des aigus",
  37: "Enregistrement",
  29: "Micro on/off",
  31: "Actualités Nothing",
  32: "Nothing Radio",
  33: "Essential Space",
  17: "Faible latence",
  23: "Volume",
}
export const gestures: Record<number, string> = {
  1: "Pression simple",
  10: "Rotation",
  11: "Pincement simultané",
  2: "Double pression",
  3: "Triple pression",
  7: "Appui long",
  9: "Double pression puis maintien",
}
type Slots = Record<number, number[]>
function slots(model: Model, version?: string): Slots {
  if (model === "B157" && stickNoiseReduction(version))
    return { 2: [8, 9, 11], 3: [8, 9, 11], 7: [10, 18, 19, 11], 9: [10, 18, 19, 11, 1] }
  if (model === "B157" || model === "B174")
    return { 2: [8, 9, 11], 3: [8, 9, 11], 7: [18, 19, 11], 9: [18, 19, 11, 1] }
  if (model === "B189")
    return { 2: [8, 9, 11, 1], 3: [8, 9, 11, 1], 7: [18, 19, 11, 1], 9: [18, 19, 11, 1] }
  if (model === "B190")
    return {
      2: [9, 8, 11],
      3: [9, 8, 11, 1],
      7: [10, 18, 19, 37, 11, 29, 1],
      9: [10, 18, 19, 37, 11, 1],
      11: [37, 1],
    }
  if (model === "B181") return { 3: [8, 9, 11, 1], 7: [10, 1] }
  if (["B155", "B173", "B171", "B162"].includes(model)) {
    const ear3 = model === "B173"
    return {
      2: [8, 9, 11],
      3: ear3 ? [8, 9, 11, 1] : [8, 9, 11],
      7: ear3 ? [10, 18, 19, 11, 29, 1] : [10, 18, 19, 11],
      9: [10, 18, 19, 11, 1],
    }
  }
  if (["B193", "B163", "B172", "B195", "B168", "B179", "B184", "B185", "B197"].includes(model)) {
    const pro = model === "B163"
    return {
      2: pro ? [2, 8, 9, 11] : [2, 8, 9, 11, 1],
      3: pro ? [8, 9, 11] : [8, 9, 11, 1],
      7: pro ? [10, 11] : [10, 11, 1],
      9: [18, 19, 11, 1],
    }
  }
  return {}
}
function caseSlots(model: Model): Slots {
  if (model === "B173") return { 7: [11, 1] }
  if (["B172", "B195", "B189"].includes(model)) {
    const press = [2, 9, 8, 11, 17, 1]
    return {
      1: press,
      2: press,
      3: press,
      7: model === "B189" ? [11, 17, 1] : [10, 11, 17, 1],
      10: [23, 1],
    }
  }
  return {}
}
// Hardware controls are indexed by device, physical button and gesture.
// Two different buttons can both report a long press on the same headset.
export type ControlGroup = { side: number; button: number; label: string; slots: Slots }
function controls(model: Model, version?: string) {
  const groups: ControlGroup[] = []
  function add(side: number, button: number, label: string, slots: Slots) {
    // ControlConfigurationEntity defines the two-mode variations of operation 10.
    // Ear (1) explicitly disables the selector. Ear (stick) lacks transparency.
    if (!["B181", "B157", "B195", "B197"].includes(model)) {
      for (const [gesture, choices] of Object.entries(slots)) {
        if (choices.includes(10)) slots[+gesture] = [...choices, 20, 21, 22]
      }
    }
    if (Object.keys(slots).length) groups.push({ side, button, label, slots })
  }
  add(2, 1, "Gauche", slots(model, version))
  add(3, 1, "Droite", slots(model, version))
  add(4, 1, "Boîtier", caseSlots(model))
  if (model === "B172" || model === "B189") add(4, 9, "Boîtier en appel", { 2: [3, 25, 1], 3: [26, 1] })
  if (model === "B164") add(6, 1, "Bouton", { 2: [8, 9, 11], 3: [8, 9, 11], 7: [10] })
  if (["B170", "B175", "B186", "B192"].includes(model)) {
    add(6, 1, "Molette", { 7: model === "B175" ? [10] : [10, 1] })
    const core = [11, 10, 29, 1]
    const press =
      model === "B170"
        ? [...core, 27, 34]
        : model === "B175"
          ? [...core, 27]
          : model === "B186"
            ? [...core, 24, 34]
            : [...core, 24]
    add(6, 10, "Bouton", { 1: press, 7: press.filter((a) => a !== 24) })
  }
  if (model === "B175") add(6, 5, "Curseur", { 1: [35, 36] })
  if (model.startsWith("E")) add(7, 1, "Bouton", { 7: [28, 27] })
  return groups
}

// Bluetooth intensity bytes for each active level, in ascending order.
// B195 and B197 use a different scale from the original CMF revisions.
const bassSteps = [2, 4, 6, 8, 10]
const shortBassSteps = [5, 10]
const bassProfiles: Partial<Record<Model, number[]>> = {
  B162: bassSteps,
  B164: bassSteps,
  B168: bassSteps,
  B170: bassSteps,
  B171: bassSteps,
  B172: bassSteps,
  B173: bassSteps,
  B179: bassSteps,
  B184: bassSteps,
  B185: bassSteps,
  B193: shortBassSteps,
  B186: shortBassSteps,
  B189: shortBassSteps,
  B195: shortBassSteps,
  B197: shortBassSteps,
}

export const revisions: Partial<Record<Model, string>> = {
  B162: "B183",
  B172: "B187",
  B186: "B198",
  B173: "B201",
}
// Only compare the two components that Android specifies for *.*.x.y.
// No version is assumed for an unknown reply. The normal read guards still apply.
export function versionAllows(model: Model, version: string | undefined, key: string) {
  const match = version?.match(/^\d+\.\d+\.(\d+)\.(\d+)$/)
  if (key === "adapterVolume")
    return model === "B174" && !!match && Number(match[1]) === 1 && Number(match[2]) === 27
  if (!match) return true
  const atLeast = (patch: number) =>
    Number(match[1]) > 1 || (Number(match[1]) === 1 && Number(match[2]) >= patch)
  if (key === "advanced" && model === "B155") return atLeast(95)
  if (key === "advanced" && model === "B157") return atLeast(80)
  if (key === "soundProfile" && model === "B170") return atLeast(75)
  if (key === "moreVolume" && model === "B189") return atLeast(84)
  if (key === "dual" && model === "E494") return atLeast(49)
  if (key === "dual" && model === "E495") return atLeast(41)
  return true
}
// IOTEarStickWhite only advertises noise reduction on the x.x.2.x branch.
export function stickNoiseReduction(version?: string) {
  return /^\d+\.\d+\.2\.\d+$/.test(version ?? "")
}
// This catalogue flag routes Ear (note) setup to the separate Essential app.
const essentialStores = [
  ["Google Play", "https://play.google.com/store/apps/details?id=com.nothing.napkin"],
  ["App Store", "https://apps.apple.com/app/id6770790125"],
] as const

export function profile(model: Model, version?: string) {
  const readOnly = model === "B191"
  const speaker = model.startsWith("E")
  const stereo = ["B164", "B175", "B170", "B186", "B192"].includes(model)
  return {
    readOnly,
    essentialStores: model === "B191" ? essentialStores : undefined,
    speaker,
    controls: controls(model, version),
    fitTest: ["B155", "B171", "B172", "B195", "B162", "B184", "B179", "B197", "B173", "B190"].includes(
      model,
    ),
    experimental: ["B191", "B193", "E494", "E495"].includes(model),
    bassSteps: bassProfiles[model],
    batteryIds: speaker ? [7] : stereo ? [6] : [2, 3, 4],
    dual:
      !readOnly && !["B181", "B157", "B163"].includes(model) && versionAllows(model, version, "dual"),
    caseSlots: caseSlots(model),
    superMic: model === "B173",
    slots: slots(model, version),
    inEar:
      !readOnly && !speaker && !["B193", "B164", "B174", "B185", "B175", "B189", "B186"].includes(model),
    anc:
      model === "B157"
        ? stickNoiseReduction(version)
        : !readOnly && !speaker && !["B174", "B189"].includes(model),
    passThrough: model !== "B157",
    levels:
      model === "B181"
        ? [3, 1]
        : model === "B163"
          ? [3, 2, 1]
          : model === "B168" || model === "B185" || model === "B157"
            ? [1]
            : [3, 2, 1, 4],
    ...equalizer(model),
  }
}
