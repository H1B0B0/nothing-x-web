import { useState } from "react"
import { HeartPulse } from "lucide-react"
import { Switch } from "./Controls"
import type { Run } from "./CmfPanel"
import type { Sensor } from "../device/cmf/session"

const names: Record<Sensor, string> = {
  pulse: "Suivi cardiaque",
  oxygen: "Suivi SpO₂",
  stress: "Suivi du stress",
}

function SensorSetting({ sensor, run }: { sensor: Sensor; run: Run }) {
  const [enabled, set] = useState<boolean>()
  const label = names[sensor]
  if (enabled === undefined)
    return (
      <div className="row">
        <span>{label}</span>
        <button
          className="pill min-h-11"
          aria-label={"Lire · " + label}
          onClick={() =>
            run(async (session) => {
              const value = await session.monitoring(sensor)
              set(value)
              return label + (value ? " · activé" : " · désactivé")
            })
          }
        >
          Vérifier
        </button>
      </div>
    )
  return (
    <Switch
      label={label}
      value={enabled}
      toggle={(next) => {
        if (
          !confirm((next ? "Activer" : "Désactiver") + " le " + label.toLowerCase() + " sur la montre ?")
        )
          return
        run(async (session) => {
          set(undefined)
          await session.changeMonitoring(sensor, enabled, next)
          set(next)
          return label + (next ? " · activé" : " · désactivé")
        })
      }}
    />
  )
}

export function HealthSensors({ run }: { run: Run }) {
  return (
    <div className="space-y-2">
      <p className="flex items-center gap-2 font-medium">
        <HeartPulse size={18} aria-hidden className="text-accent" />
        Suivi automatique
      </p>
      <p className="text-xs leading-relaxed text-soft">
        Vérifiez chaque réglage avant de le modifier. La montre prend les mesures à son rythme et
        consomme davantage de batterie.
      </p>
      {(Object.keys(names) as Sensor[]).map((sensor) => (
        <SensorSetting key={sensor} sensor={sensor} run={run} />
      ))}
    </div>
  )
}
