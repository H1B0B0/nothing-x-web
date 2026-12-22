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
}
export const strengths: Record<number, string> = { 3: "Faible", 2: "Moyen", 1: "Élevé", 4: "Adaptatif" }
export const actions: Record<number, string> = {
  1: "Aucune action",
  2: "Lecture / Pause",
  8: "Piste précédente",
  9: "Piste suivante",
  10: "Contrôle du bruit",
  11: "Assistant vocal",
  18: "Volume +",
  19: "Volume −",
  20: "Bruit (2 modes)",
  21: "Bruit (2 modes)",
  22: "Bruit (2 modes)",
  29: "Micro on/off",
  33: "Essential Space",
  17: "Faible latence",
  23: "Volume",
}
export const gestures: Record<number, string> = {
  1: "Pression simple",
  10: "Rotation",
  2: "Double pression",
  3: "Triple pression",
  7: "Appui long",
  9: "Double appui long",
}
type Slots = Record<number, number[]>
function slots(model: Model): Slots {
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
  if (["B163", "B172", "B195", "B168", "B179", "B184", "B185", "B197"].includes(model)) {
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
  if (model === "B173") return { 7: [33, 11, 1] }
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
const standard = ["Équilibré", "Voix", "Aigus", "Basses"]
const listening = ["Dirac", "Rock", "Électro", "Pop", "Voix", "Classique"]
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
  B186: shortBassSteps,
  B189: shortBassSteps,
  B195: shortBassSteps,
  B197: shortBassSteps,
}

export function profile(model: Model) {
  const modes = ["B172", "B195", "B168", "B179", "B197", "B184", "B185", "B175", "B189"].includes(model)
  const stereo = ["B164", "B175", "B170", "B186", "B192"].includes(model)
  return {
    bassSteps: bassProfiles[model],
    batteryIds: stereo ? [6] : [2, 3, 4],
    dual: !["B181", "B157", "B163"].includes(model),
    caseSlots: caseSlots(model),
    superMic: model === "B173",
    slots: slots(model),
    inEar: !["B164", "B174", "B185", "B175", "B189", "B186"].includes(model),
    anc: !["B174", "B189", "B157"].includes(model),
    levels:
      model === "B181"
        ? [3, 1]
        : model === "B163"
          ? [3, 2, 1]
          : model === "B168" || model === "B185"
            ? [1]
            : [3, 2, 1, 4],
    presets: modes ? listening : standard,
    eqRead: modes ? 0xc050 : 0xc01f,
    eqWrite: modes ? 0xf01d : 0xf010,
  }
}
