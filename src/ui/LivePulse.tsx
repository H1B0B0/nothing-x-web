import { useEffect, useState } from "react"
import { HeartPulse } from "lucide-react"
import { heartRate } from "../device/watchData"

type Reading =
  | { state: "idle" | "waiting" }
  | { state: "live" | "once"; bpm: number }
  | { state: "error"; message: string }

function denied(error: unknown) {
  return error instanceof Error && (error.name === "NotAllowedError" || error.name === "SecurityError")
}

function explanation(error: unknown) {
  const name = error instanceof Error ? error.name : ""
  if (denied(error))
    return "Accès au capteur refusé. Dans « Montres CMF », utilisez « Choisir une montre » pour redemander l’accès dans le navigateur."
  if (name === "NotFoundError" || name === "NotSupportedError")
    return "Cette montre ne partage pas son pouls par Bluetooth standard dans cette connexion."
  return "Lecture interrompue. Réveillez la montre et vérifiez la connexion Bluetooth."
}

export function LivePulse({
  source,
  openHealth,
}: {
  source: BluetoothRemoteGATTServer
  openHealth?: () => void
}) {
  const [reading, setReading] = useState<Reading>({ state: "idle" })
  const active = reading.state !== "idle" && reading.state !== "error"
  useEffect(() => {
    if (!active) return
    let cancelled = false
    let subscribed = false
    let field: BluetoothRemoteGATTCharacteristic | undefined
    let timer: number
    const reset = () => setReading({ state: "idle" })
    const hide = () => {
      if (document.hidden) reset()
    }
    const fail = (message: string) => setReading({ state: "error", message })
    function expire() {
      clearTimeout(timer)
      timer = window.setTimeout(
        () => fail("Aucune mesure récente. Vérifiez le contact avec le poignet."),
        10000,
      )
    }
    function update() {
      if (cancelled || document.hidden) return
      const bpm = heartRate(field?.value)
      if (!bpm) {
        setReading({ state: "waiting" })
        return
      }
      expire()
      setReading({ state: "live", bpm })
    }
    async function start() {
      try {
        const service = await source.getPrimaryService(0x180d)
        if (cancelled) return
        field = await service.getCharacteristic(0x2a37)
        if (cancelled) return
        const { notify, indicate, read } = field.properties
        if (notify || indicate) {
          field.addEventListener("characteristicvaluechanged", update)
          try {
            await field.startNotifications()
            if (cancelled) await field.stopNotifications()
            else subscribed = true
            return
          } catch (error) {
            field.removeEventListener("characteristicvaluechanged", update)
            if (cancelled || document.hidden) return
            // Some devices allow a single read but reject subscriptions.
            if (!read || denied(error) || !source.connected) throw error
          }
        }
        if (read) {
          const bpm = heartRate(await field.readValue())
          if (cancelled || document.hidden) return
          if (!bpm) return fail("La montre n’a renvoyé aucune mesure valide.")
          setReading({ state: "once", bpm })
          clearTimeout(timer)
          timer = window.setTimeout(reset, 10000)
        } else fail("Le service cardiaque est présent mais aucune lecture n’est disponible.")
      } catch (error) {
        if (!cancelled) fail(explanation(error))
      }
    }
    document.addEventListener("visibilitychange", hide)
    window.addEventListener("pagehide", reset)
    expire()
    void start()
    return () => {
      cancelled = true
      document.removeEventListener("visibilitychange", hide)
      window.removeEventListener("pagehide", reset)
      clearTimeout(timer)
      field?.removeEventListener("characteristicvaluechanged", update)
      if (subscribed) void field?.stopNotifications().catch(() => {})
    }
  }, [active, source])
  return (
    <section className="card space-y-3">
      <div className="row">
        <h2 className="font-medium">Fréquence cardiaque</h2>
        <HeartPulse size={21} className={"bpm" in reading ? "text-accent" : "text-soft"} aria-hidden />
      </div>
      {reading.state === "idle" && (
        <p className="text-sm leading-relaxed text-soft">
          Portez la montre et restez immobile. Lecture locale si le capteur partage le pouls par
          Bluetooth. Aucune mesure conservée.
        </p>
      )}
      {"bpm" in reading && (
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="text-3xl font-medium tabular-nums">{reading.bpm} bpm</p>
          <span className="text-xs text-soft">
            {reading.state === "live" ? "En direct" : "Lecture ponctuelle"}
          </span>
        </div>
      )}
      <div role="status" className="text-sm leading-relaxed empty:hidden">
        {reading.state === "waiting" && "En attente du capteur…"}
        {reading.state === "error" && (
          <div className="space-y-2">
            <p>{reading.message}</p>
            <p className="text-soft">
              Pour une mesure immédiate, ouvrez « Fréquence cardiaque » sur la montre et restez immobile.
            </p>
            <p className="text-xs text-soft">
              Sans clé CMF, vous pouvez aussi ouvrir une séance TCX dans « Activité · Fichiers locaux ».
            </p>
          </div>
        )}
      </div>
      <button className="pill w-full" onClick={() => setReading({ state: active ? "idle" : "waiting" })}>
        {reading.state === "once"
          ? "Effacer la mesure"
          : active
            ? "Arrêter la lecture"
            : reading.state === "error"
              ? "Réessayer"
              : "Lire le pouls"}
      </button>
      {openHealth && !active && (
        <button
          className="row min-h-11 w-full gap-3 border-t border-soft/15 pt-3 text-left text-sm"
          onClick={openHealth}
        >
          <span>Santé CMF</span>
          <span className="text-right text-xs text-soft">Historique · Clé requise</span>
        </button>
      )}
    </section>
  )
}
