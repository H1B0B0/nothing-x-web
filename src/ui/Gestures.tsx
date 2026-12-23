import { gestureGuide } from "../device/gestureGuide"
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
  const guide = gestureGuide(d.model, group.side)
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
                  {a === 10 && slots[g.type].includes(20)
                    ? "Bruit · les 3 modes"
                    : (actions[a] ?? "Autre action")}
                </option>
              ))}
            </Select>
          </label>
        ))
      ) : (
        <p>Aucun geste configurable reçu pour ce profil.</p>
      )}
      {guide.length > 0 && (
        <details className="rounded-3xl bg-tile px-5 py-4 text-sm">
          <summary className="cursor-pointer font-medium">Guide des gestes</summary>
          <dl className="mt-3 divide-y divide-soft/15">
            {guide.map(([gesture, action]) => (
              <div className="grid gap-1 py-2" key={gesture}>
                <dt className="text-xs text-soft">{gesture}</dt>
                <dd>{action}</dd>
              </div>
            ))}
          </dl>
        </details>
      )}
      <p className="text-sm text-soft">
        {d.status === "demo"
          ? "Ces changements sont simulés."
          : "Les changements sont envoyés directement à l’appareil sélectionné."}
      </p>
    </>
  )
}
