import type { Model } from "./models.ts"

// Fixed gestures and in-call contexts from Android ear_white_list. A call action
// may share a button with the media action. Never write it into a media slot.
export function gestureGuide(model: Model, side: number) {
  if (side === 4) {
    if (model === "B173")
      return [
        ["Double pression", "Verrouiller le Super Mic"],
        ["Maintien", "TALK, selon le mode du micro"],
      ]
    if (["B172", "B189"].includes(model))
      return [
        ["Double pression en appel", "Répondre ou gérer le micro selon la configuration"],
        ["Triple pression en appel", "Raccrocher ou refuser"],
        ["Double pression puis maintien", "Verrouiller ou déverrouiller la molette"],
        ...(model === "B189" ? [["Maintien, boîtier ouvert", "Associer un appareil"]] : []),
      ]
    return []
  }
  if (model === "B181")
    return [
      ["Double toucher", "Lecture, pause ou réponse à un appel"],
      ["Glissement", "Volume"],
    ]
  if (["B172", "B179", "B184"].includes(model))
    return [
      ["Double toucher", "Répondre"],
      ["Triple toucher", "Raccrocher ou refuser"],
    ]
  if (["B163", "B168", "B185", "B193"].includes(model))
    return [
      ["Double toucher", "Répondre ou raccrocher"],
      ["Triple toucher", "Refuser un appel"],
    ]
  if (model === "B164")
    return [
      ["Pression simple", "Lecture, pause ou réponse à un appel"],
      ["Double pression sur la molette", "Changer de source Bluetooth"],
      ["Rotation", "Volume"],
      ["Maintien du bouton", "Associer un appareil"],
    ]
  if (["B170", "B186", "B192"].includes(model))
    return [
      ["Pression sur la molette", "Lecture ou pause"],
      ["Rotation", "Volume"],
      ["Palette", "Piste précédente ou suivante, répondre ou raccrocher"],
      ["Palette maintenue", "Avance rapide"],
      ...(model === "B192" ? [["Commutateur", "Activer l’égaliseur"]] : []),
    ]
  if (model === "B175" || model === "E494" || model === "E495") {
    const headset = model === "B175"
    return [
      ["Pression simple", headset ? "Lecture, pause ou réponse à un appel" : "Lecture ou pause"],
      ["Double pression", headset ? "Piste suivante ou refus d’un appel" : "Piste suivante"],
      ["Triple pression", "Piste précédente"],
      ["Rotation", "Volume"],
    ]
  }
  if (["B155", "B157", "B162", "B171", "B173", "B174", "B189", "B190"].includes(model))
    return [
      ["Pression simple", "Lecture, pause, répondre ou raccrocher"],
      ["Double pression", "Refuser un appel"],
    ]
  return []
}
