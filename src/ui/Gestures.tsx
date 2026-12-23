import { useState } from "react"
import { actions, gestures } from "../device/models"
import type { Device } from "../device/useDevice"
import { Options, Select } from "./Controls"

export function Gestures({ device: d }: { device: Device }) {
  const groups = d.profile.controls
  const [side, set] = useState(groups[0]?.label)
  const group = groups.find((g) => g.label === side) ?? groups[0]
  if (!group) return null
  const { slots } = group
  const rows = d.state.gestures?.filter(
    (g) => g.side === group.side && g.common === group.button && slots[g.type],
  )
  return (
    <>
      <Options options={groups.map((g) => g.label)} current={group.label} select={set} />
      {rows?.length ? (
        rows.map((g) => (
          <label
            key={g.type}
            className="flex flex-col gap-2 text-sm sm:flex-row sm:items-center sm:justify-between"
          >
            <span className="sm:max-w-[40%]">{group.button === 5 ? "Réglage" : gestures[g.type]}</span>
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
