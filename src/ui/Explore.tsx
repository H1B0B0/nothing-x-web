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

function graph(bands: Band[]) {
  return bands
    .map(({ gain, frequency }, i) => {
      const x = 6 + (268 * Math.log10(frequency / 20)) / 3
      return (i === 0 ? "M" : "L") + x.toFixed(2) + " " + (42 - gain * 6)
    })
    .join(" ")
}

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
      <svg
        viewBox="0 0 280 84"
        className="mt-3 w-full"
        aria-label="Comparaison des gains de bande"
        role="img"
      >
        <path d="M0 42 H280" stroke="currentColor" opacity=".18" />
        <path d={graph(values)} fill="none" stroke="currentColor" strokeDasharray="3 4" opacity=".7" />
        <path
          d={graph(draft.bands)}
          stroke="currentColor"
          className="text-accent"
          strokeWidth="2.5"
          strokeLinejoin="round"
          fill="none"
        />
      </svg>
      <p className="row font-mono text-xs text-soft">
        <span>20 Hz</span>
        <span>± 6 dB</span>
        <span>20 kHz</span>
      </p>
      <p className="my-3 text-xs leading-relaxed text-soft">
        Sélection locale · La ligne rouge relie les gains du profil proposé. Les pointillés indiquent vos
        réglages.{" "}
        {onChoose
          ? "Chargez le profil pour le modifier avant de l’appliquer."
          : "Comparaison seule sur ce casque."}
      </p>
      {onChoose && (
        <button className="pill w-full bg-tile" onClick={() => onChoose(draft)}>
          Charger dans l’éditeur
        </button>
      )}
    </details>
  )
}
