import { batteryLabels, devices, type Model } from "../models.ts"
import type { State } from "../settings.ts"

// Only fixed catalogue labels leave the PWA. No Bluetooth name, address or audio.
type Source = { id: number; model: Model; state: Pick<State, "battery"> }
export function batteryAlerts(previous: readonly Source[], current: readonly Source[]) {
  const alerts: string[] = []
  for (const item of current) {
    const old = previous.find((d) => d.id === item.id && d.model === item.model)?.state.battery
    const levels = item.state.battery
    if (!old || !levels) continue
    const changes: string[] = []
    for (const [key, cell] of Object.entries(levels)) {
      const before = old[+key],
        name = batteryLabels[+key]
      if (!name || !before || !cell) continue
      if (before.percent > 20 && cell.percent <= 20 && !cell.charging)
        changes.push(name + " " + cell.percent + " %")
      else if (before.charging && before.percent < 100 && cell.percent === 100)
        changes.push(name + " chargé à 100 %")
    }
    if (changes.length) alerts.push(devices[item.model] + " · " + changes.join(", "))
  }
  return alerts
}
