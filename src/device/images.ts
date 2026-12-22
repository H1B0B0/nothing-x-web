import type { Model } from "./models"
const photos: Record<Exclude<Model, "B173">, string> = {
  B181: "ear-1",
  B155: "ear-2",
  B171: "ear",
  B162: "ear-a",
  B190: "ear-3a",
  B157: "ear-stick",
  B174: "ear-open",
  B168: "cmf-buds",
  B163: "cmf-buds-pro",
  B172: "cmf-buds-pro-2",
  B195: "cmf-buds-pro-2",
  B179: "cmf-buds-2",
  B197: "cmf-buds-2",
  B184: "cmf-buds-2-plus",
  B185: "cmf-buds-2a",
  B189: "cmf-clip-pro",
  B164: "cmf-neckband-pro",
  B175: "cmf-headphone-pro",
  B170: "headphone-1",
  B186: "headphone-a",
  B192: "headphone-1-pro",
}
export function photo(model: Model, black: boolean) {
  if (model === "B173") return black ? "/ear-3-black.webp" : "/ear-3-white.webp"
  return "/devices/" + photos[model] + ".webp"
}
