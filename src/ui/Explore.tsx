import { EqChart } from "./EqChart"
import { useState } from "react"
import { neutralBands, type Band } from "../device/bands"

// Original presets. The gallery previews a draft and never opens a device.
const library = [
  { name: "Voix nettes", gains: [-2, -1, -1, 0, 2, 2, 1, 0] },
  { name: "Graves ronds", gains: [3, 2, 1, 0, -1, 0, 0, -1] },
  { name: "Acoustique", gains: [0, 1, 0, -1, 1, 2, 1, 1] },
  { name: "Écoute douce", gains: [1, 1, 0, 0, 0, -1, -2, -2] },
].map(({ name, gains }) => ({
  name,
  bands: neutralBands().map((band, i) => ({ ...band, gain: gains[i] })),
}))

export function Explore({
  values,
  onChoose,
}: {
  values: Band[]
  onChoose?: (value: (typeof library)[number]) => void
}) {
  const [picked, pick] = useState(0)
  const draft = library[picked]
  return (
    <details className="rounded-2xl bg-page p-4 text-sm">
      <summary className="cursor-pointer font-medium">Explorer des profils</summary>
      <div className="mt-4 grid grid-cols-2 gap-2">
        {library.map(({ name }, i) => (
          <button
            key={i}
            className="rounded-2xl bg-tile px-1 py-3 text-xs aria-pressed:bg-ink aria-pressed:text-page"
            aria-pressed={i === picked}
            onClick={() => pick(i)}
          >
            {name}
          </button>
        ))}
      </div>
      <EqChart values={draft.bands} compare={values} />
      <p className="my-3 text-xs leading-relaxed text-soft">
        La ligne rouge estime la réponse des filtres du profil proposé. Les pointillés indiquent votre
        courbe actuelle.
      </p>
      {onChoose && (
        <button className="pill w-full bg-tile" onClick={() => onChoose(draft)}>
          Charger dans l’éditeur
        </button>
      )}
    </details>
  )
}
