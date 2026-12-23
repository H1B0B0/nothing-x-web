import { useEffect, useRef, useState } from "react"
import type { AudioDevice } from "../device/useSessions"
import { batteryAlerts } from "../device/cmf/alerts"
import type { Run } from "./CmfPanel"

export function CmfAlerts({ audio, run, busy }: { audio: AudioDevice[]; run: Run; busy: boolean }) {
  const [enabled, setEnabled] = useState(false)
  const previous = useRef(audio)
  const next = useRef(0)
  useEffect(() => {
    if (!enabled || busy || document.hidden) return
    const alerts = batteryAlerts(previous.current, audio)
    previous.current = audio
    if (!alerts.length || Date.now() < next.current) return
    next.current = Date.now() + 30000
    run(async (s) => {
      await s.sendMessage(
        "Nothing X Web",
        alerts.length === 1 ? alerts[0] : "Plusieurs appareils · Vérifiez leurs batteries.",
      )
      return "Alerte batterie envoyée à la montre."
    })
  }, [enabled, audio, busy, run])
  if (!audio.length) return null
  return (
    <label className="flex items-start gap-3 rounded-2xl bg-tile p-4">
      <input
        type="checkbox"
        checked={enabled}
        className="mt-1"
        onChange={(e) => {
          previous.current = audio
          setEnabled(e.target.checked)
        }}
      />
      <span>
        Alertes batterie sur la montre
        <span className="mt-1 block text-xs leading-relaxed text-soft">
          Pendant cette session au premier plan, envoyez une alerte quand un appareil audio passe à 20 %
          ou moins, ou termine sa charge. Une alerte maximum toutes les 30 secondes.
        </span>
      </span>
    </label>
  )
}
