import { useState } from "react"
import { actions, gestures } from "../device/models"
import type { Device } from "../device/useDevice"
import { Options, Select } from "./Controls"

export function Gestures({ device: d }: { device: Device }) {
  const sides = Object.keys(d.profile.slots).length ? ["Gauche", "Droite"] : []
  if (Object.keys(d.profile.caseSlots).length) sides.push("Boîtier")
  const [side, set] = useState(sides[0])
  const slots = side === "Boîtier" ? d.profile.caseSlots : d.profile.slots
  const sideId = side === "Boîtier" ? 4 : side === "Droite" ? 3 : 2
  const rows = d.state.gestures?.filter((g) => g.side === sideId && g.common === 1 && slots[g.type])
  return (
    <>
      <Options options={sides} current={side} select={set} />
      {rows?.length ? (
        rows.map((g) => (
          <label
            key={g.type}
            className="flex flex-col gap-2 text-sm sm:flex-row sm:items-center sm:justify-between"
          >
            <span className="sm:max-w-[40%]">{gestures[g.type]}</span>
            <Select
              compact
              value={g.action}
              onChange={(e) => d.change({ gesture: { ...g, action: Number(e.target.value) } })}
            >
              {[...new Set([...slots[g.type], g.action])].map((a) => (
                <option key={a} value={a}>
                  {actions[a] ?? "Autre action"}
                </option>
              ))}
            </Select>
          </label>
        ))
      ) : (
        <p>Aucun geste configurable reçu pour ce profil.</p>
      )}
      <p className="text-sm text-soft">
        {d.status === "demo"
          ? "Ces changements sont simulés."
          : "Les changements sont envoyés directement à l’appareil sélectionné."}
      </p>
    </>
  )
}
