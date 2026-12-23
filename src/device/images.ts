import type { Model } from "./models"
const photos: Record<Exclude<Model, "B173" | "B163" | "B164">, string> = {
  B181: "ear-1",
  B155: "ear-2",
  B171: "ear",
  B162: "ear-a",
  B190: "ear-3a",
  B157: "ear-stick",
  B174: "ear-open",
  B168: "cmf-buds",
  B172: "cmf-buds-pro-2",
  B195: "cmf-buds-pro-2",
  B179: "cmf-buds-2",
  B197: "cmf-buds-2",
  B184: "cmf-buds-2-plus",
  B185: "cmf-buds-2a",
  B189: "cmf-clip-pro",
  B175: "cmf-headphone-pro",
  B170: "headphone-1",
  B186: "headphone-a",
  B192: "headphone-1-pro",
  B191: "B191-white",
  B193: "B193-blue",
  E494: "E494-orange",
  E495: "E495-teal",
}
export function photo(model: Model) {
  if (model === "B173") return "/ear-3-white.webp"
  if (model === "B163") return "/variants/B163-white.webp"
  if (model === "B164") return "/variants/B164-orange.webp"
  return (photos[model].startsWith(model) ? "/variants/" : "/devices/") + photos[model] + ".webp"
}

// Use the paired, transparent product shots for a uniform silhouette in the
// small picker tiles. The dashboard can show the larger shots with the case.
const finishes: Partial<Record<Model, string>> = {
  B155: "white",
  B181: "black",
  B171: "white",
  B162: "yellow",
  B190: "pink",
  B157: "white",
  B174: "blue",
  B168: "orange",
  B172: "blue",
  B195: "blue",
  B179: "green",
  B197: "green",
  B184: "blue",
  B185: "orange",
  B189: "white",
  B175: "green",
  B170: "grey",
  B186: "pink",
  B192: "silver",
}

export function thumbnail(model: Model) {
  const finish = finishes[model]
  return finish ? `/variants/${model}-${finish}.webp` : photo(model)
}
