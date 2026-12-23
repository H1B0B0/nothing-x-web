import { useState } from "react"
import { quickActions, buttons, assignable, type Assignment } from "../device/cmf/quickActions"

import type { Bytes } from "../device/cmf/frames"
import { Select } from "./Controls"

export function CmfQuickActions({
  data,
  save,
  section,
}: {
  data: Bytes
  section: Assignment
  save: (actions: number[]) => void
}) {
  const current = quickActions(data, buttons[section])
  const [values, setValues] = useState(() => current.map((row) => row.code))
  return (
    <div className="space-y-3">
      <p className="text-xs leading-relaxed text-soft">
        {section === "crown"
          ? "Personnalisez le double appui sur la couronne."
          : "Choisissez une action pour chaque contexte."}{" "}
        Les raccourcis liés à un service ou à un sport peuvent être conservés. Leur réactivation
        nécessite Nothing X.
      </p>
      {current.map(({ name, actions }, i) => (
        <label className="block space-y-1" key={name}>
          <span>{name}</span>
          <Select
            aria-label={name}
            value={values[i]}
            onChange={(event) => {
              const choice = Number(event.target.value)
              setValues(values.map((v, j) => (i === j ? choice : v)))
            }}
          >
            {actions.map((label, j) =>
              label && (assignable(i, j) || current[i].code === j) ? (
                <option key={j} value={j}>
                  {label}
                  {j === 5 && current[i].sport ? " · " + current[i].sport : ""}
                </option>
              ) : null,
            )}
          </Select>
        </label>
      ))}
      <button
        className="pill w-full bg-ink text-page"
        disabled={current.every((row, i) => row.code === values[i])}
        onClick={() => {
          if (
            values[0] !== current[0].code &&
            !assignable(0, current[0].code) &&
            !confirm("Remplacer le raccourci actuel ? Il faudra utiliser Nothing X pour le rétablir.")
          )
            return
          save(values)
        }}
      >
        Enregistrer les raccourcis
      </button>
    </div>
  )
}
