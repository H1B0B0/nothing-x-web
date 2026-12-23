import { useEffect, useState } from "react"
import { HeartPulse } from "lucide-react"
import { heartRate } from "../device/watchData"

// No subscription on connect. Discard readings when hidden or switched away.
export function LivePulse({ source }: { source: BluetoothRemoteGATTServer }) {
  const [active, setActive] = useState(false)
  const [message, setMessage] = useState("")
  useEffect(() => {
    if (!active) return
    let cancelled = false
    let field: BluetoothRemoteGATTCharacteristic | undefined
    let stale: number | undefined
    const hide = () => {
      if (document.hidden) {
        setActive(false)
        setMessage("")
      }
    }
    const update = () => {
      if (cancelled) return
      const value = heartRate(field?.value)
      setMessage(value ? value + " bpm" : "En attente du capteur…")
      clearTimeout(stale)
      stale = window.setTimeout(() => setMessage("Aucune mesure récente."), 10000)
    }
    const timer = window.setTimeout(() => {
      setActive(false)
      setMessage("Aucune réponse du capteur.")
    }, 10000)
    document.addEventListener("visibilitychange", hide)
    async function subscribe() {
      try {
        const service = await source.getPrimaryService(0x180d)
        if (cancelled) return
        field = await service?.getCharacteristic(0x2a37)
        if (cancelled) return
        if (!field?.properties.notify) throw Error()
        field.addEventListener("characteristicvaluechanged", update)
        await field.startNotifications()
        if (cancelled) await field.stopNotifications()
        else if (!stale) stale = window.setTimeout(() => setMessage("Aucune mesure récente."), 10000)
        clearTimeout(timer)
      } catch {
        if (!cancelled) {
          setMessage("Service cardiaque standard indisponible ou non autorisé sur cette montre.")
          setActive(false)
        }
      }
    }
    void subscribe()
    return () => {
      cancelled = true
      document.removeEventListener("visibilitychange", hide)
      clearTimeout(stale)
      clearTimeout(timer)
      field?.removeEventListener("characteristicvaluechanged", update)
      if (field?.properties.notify) void field.stopNotifications().catch(() => {})
    }
  }, [active, source])
  return (
    <section className="card space-y-3">
      <div className="row">
        <h2 className="font-medium">Fréquence cardiaque</h2>
        <HeartPulse size={21} />
      </div>
      <p className="text-sm text-soft">
        Lecture locale à la demande si la montre diffuse le pouls par Bluetooth standard. Aucune mesure
        conservée.
      </p>
      {message && <p className="tabular-nums">{message}</p>}
      <button
        className="pill w-full"
        onClick={() => {
          setMessage(active ? "" : "En attente du capteur…")
          setActive(!active)
        }}
      >
        {active ? "Arrêter la lecture" : "Lire le pouls"}
      </button>
    </section>
  )
}
