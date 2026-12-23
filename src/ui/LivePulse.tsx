import { useEffect, useState } from "react"
import { HeartPulse, LoaderCircle, RotateCw } from "lucide-react"
import { heartRate } from "../device/watchData"
import { PulseChart, type PulseSample } from "./PulseChart"

type Reading =
  | { state: "idle" | "waiting" }
  | { state: "live" | "once"; sample: PulseSample; series: PulseSample[] }
  | { state: "error"; message: string }

function denied(error: unknown) {
  return error instanceof Error && (error.name === "NotAllowedError" || error.name === "SecurityError")
}

function explanation(error: unknown) {
  const name = error instanceof Error ? error.name : ""
  if (denied(error))
    return "Accès au capteur refusé. Sélectionnez à nouveau la montre avec « Rechercher à proximité » pour autoriser le site."
  if (name === "NotFoundError" || name === "NotSupportedError")
    return "Cette montre ne partage pas son pouls par Bluetooth standard dans cette connexion."
  return "Lecture interrompue. Réveillez la montre et vérifiez le Bluetooth."
}

export function LivePulse({
  source,
  cmf,
  advertised,
  onOpenCmf,
}: {
  source: BluetoothRemoteGATTServer
  cmf: boolean
  advertised?: boolean
  onOpenCmf?: () => void
}) {
  const [reading, setReading] = useState<Reading>({ state: "idle" })
  const active = reading.state !== "idle" && reading.state !== "error"
  const wrist = advertised === false && reading.state === "idle"
  const openCmf = wrist || reading.state === "error" ? onOpenCmf : undefined
  const wristHelp = openCmf
    ? "Ouvrez votre session CMF et touchez « Écouter le pouls CMF » avant de lancer une mesure sur la montre."
    : "Ouvrez « Fréquence cardiaque » sur la montre et restez immobile." +
      (cmf ? " Retrouvez les relevés dans « Mes mesures »." : "")
  const [attempt, retry] = useState(0)
  useEffect(() => {
    if (!active) return
    let cancelled = false
    let subscribed = false
    let field: BluetoothRemoteGATTCharacteristic | undefined
    let timer: number
    let fallback: number
    let received = false
    let readingOnce = false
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
      // Chrome also dispatches a change event on readValue(). It is not a live notification.
      if (cancelled || document.hidden || readingOnce) return
      const bpm = heartRate(field?.value)
      if (!bpm) {
        setReading({ state: "waiting" })
        return
      }
      received = true
      clearTimeout(fallback)
      expire()
      const sample = { time: Date.now() / 1000, bpm }
      setReading((previous) => {
        const series = previous.state === "live" ? previous.series : []
        return { state: "live", sample, series: [...series.slice(-59), sample] }
      })
    }
    async function snapshot() {
      if (!field || cancelled || document.hidden || received) return
      readingOnce = true
      try {
        const bpm = heartRate(await field.readValue())
        if (cancelled || document.hidden) return
        if (!bpm) {
          if (!subscribed) fail("La montre n’a renvoyé aucune mesure valide.")
          return
        }
        setReading({ state: "once", sample: { time: Date.now() / 1000, bpm }, series: [] })
        clearTimeout(timer)
        timer = window.setTimeout(reset, 10000)
      } catch (error) {
        if (!cancelled && (!subscribed || denied(error))) fail(explanation(error))
      } finally {
        readingOnce = false
      }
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
            if (cancelled) {
              await field.stopNotifications()
              return
            }
            subscribed = true
            // Some sensors advertise notifications but only answer a read.
            if (read && !received) fallback = window.setTimeout(snapshot, 3000)
            return
          } catch (error) {
            field.removeEventListener("characteristicvaluechanged", update)
            if (cancelled || document.hidden) return
            if (!read || denied(error) || !source.connected) throw error
          }
        }
        if (read) await snapshot()
        else fail("Le capteur n’autorise aucune lecture sur cette connexion.")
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
      clearTimeout(fallback)
      field?.removeEventListener("characteristicvaluechanged", update)
      if (subscribed) void field?.stopNotifications().catch(() => {})
    }
  }, [active, source, attempt])
  return (
    <section className="card space-y-4 max-sm:p-5" aria-label="Pouls Bluetooth">
      <div className="row">
        <h2 className="flex items-center gap-2 font-medium">
          <HeartPulse size={22} className="text-accent" aria-hidden />
          Fréquence cardiaque
        </h2>
        {reading.state === "waiting" && (
          <LoaderCircle aria-hidden size={18} className="animate-spin text-soft" />
        )}
      </div>
      {wrist ? (
        <div className="space-y-1.5 text-sm">
          <p>Mesure au poignet</p>
          <p className="leading-relaxed text-soft">
            Le direct Bluetooth est indisponible sur cette connexion. {wristHelp}
          </p>
        </div>
      ) : (
        reading.state === "idle" && (
          <p className="text-sm leading-relaxed text-soft">
            Portez la montre au poignet.{" "}
            {advertised
              ? "Le capteur Bluetooth est disponible pour une lecture locale."
              : "Si elle diffuse votre pouls, les mesures s’afficheront ici."}
          </p>
        )
      )}
      {"sample" in reading && (
        <>
          <div className="row flex-wrap gap-y-1">
            <p className="text-[52px] font-medium leading-none tracking-tight tabular-nums">
              {reading.sample.bpm} <span className="text-lg tracking-normal text-soft">bpm</span>
            </p>
            <div className="text-xs">
              <p className="flex items-center gap-1.5">
                {reading.state === "live" && <span className="size-2 rounded-full bg-accent" />}
                {reading.state === "live" ? "En direct" : "Lecture ponctuelle"}
              </p>
              <p className="mt-1 text-soft">
                Reçu à {new Date(reading.sample.time * 1000).toLocaleTimeString("fr-FR")}
              </p>
            </div>
          </div>
          <PulseChart samples={reading.series} live />
        </>
      )}
      <div role="status" className="text-sm leading-relaxed empty:hidden">
        {reading.state === "waiting" && "En attente du capteur… Gardez le poignet immobile."}
        {reading.state === "error" && (
          <div className="space-y-2">
            <p>{reading.message}</p>
            <p className="text-soft">{wristHelp}</p>
          </div>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        {openCmf && (
          <button className="pill w-full bg-ink text-page" onClick={openCmf}>
            Accéder au pouls CMF
          </button>
        )}
        {reading.state === "once" && (
          <button
            className="pill flex flex-1 items-center justify-center gap-2 bg-ink text-page"
            onClick={() => {
              setReading({ state: "waiting" })
              retry((n) => n + 1)
            }}
          >
            <RotateCw aria-hidden size={16} />
            Relire
          </button>
        )}
        <button
          className={"pill grow " + (active || wrist || openCmf ? "" : "bg-ink text-page")}
          onClick={() => setReading({ state: active ? "idle" : "waiting" })}
        >
          {reading.state === "once"
            ? "Effacer la mesure"
            : active
              ? "Arrêter la lecture"
              : wrist || openCmf
                ? "Revérifier le direct"
                : reading.state === "error"
                  ? "Réessayer"
                  : "Lire le pouls"}
        </button>
      </div>
    </section>
  )
}
