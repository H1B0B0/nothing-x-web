import { useEffect, useRef, useState } from "react"
import { BluetoothOff, RefreshCw, Watch as WatchIcon } from "lucide-react"
import type { Watches, WatchInfo } from "../device/useWatches"

export function Watch({ add }: { add: Watches["add"] }) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState("")
  const operation = useRef<AbortController | null>(null)
  useEffect(() => () => operation.current?.abort(), [])
  async function pair() {
    if (!navigator.bluetooth) return setError("Web Bluetooth est indisponible dans ce navigateur.")
    setPending(true)
    setError("")
    const controller = new AbortController()
    operation.current = controller
    const timer = setTimeout(() => {
      controller.abort()
      setError("Délai dépassé. Vérifiez la connexion de la montre.")
      setPending(false)
    }, 25000)
    controller.signal.addEventListener("abort", () => clearTimeout(timer), { once: true })
    try {
      await add(controller.signal)
    } catch (error) {
      if (
        !controller.signal.aborted &&
        !(error instanceof DOMException && error.name === "NotFoundError")
      )
        setError("Impossible de lire la montre. Vérifiez la connexion Bluetooth.")
    } finally {
      clearTimeout(timer)
      if (!controller.signal.aborted) setPending(false)
    }
  }
  return (
    <section className="rounded-3xl bg-tile p-5 text-sm">
      <h3 className="flex items-center gap-2 font-medium">
        <WatchIcon size={18} /> Montres CMF · expérimental
      </h3>
      <p className="my-3 text-soft">
        Batterie et firmware via les services Bluetooth standard. Aucune donnée de santé.
      </p>
      <button className="pill w-full bg-ink text-page" disabled={pending} onClick={pair}>
        {pending ? "Connexion…" : "Choisir une montre"}
      </button>
      {error && (
        <p role="alert" className="mt-3">
          {error}
        </p>
      )}
    </section>
  )
}

export function WatchDashboard({ watch, watches }: { watch: WatchInfo; watches: Watches }) {
  const [busy, setBusy] = useState(false)
  const level = watch.level
  return (
    <section className="grid gap-4 md:grid-cols-[1.14fr_1fr]">
      <div className="card product relative isolate flex min-h-96 flex-col items-center justify-between overflow-hidden text-[#121213]">
        <div className="dots absolute inset-0 -z-10" />
        <div className="row w-full">
          <h1 className="title break-words">{watch.name}</h1>
          <button
            className="round shrink-0 bg-black text-white"
            aria-label="Déconnecter la montre"
            onClick={() => watches.remove(watch.source)}
          >
            <BluetoothOff size={20} />
          </button>
        </div>
        <div className="relative my-6 flex h-72 w-32 items-center justify-center rounded-[42px] bg-[#333335] shadow-xl">
          <div className="absolute -right-11 h-8 w-5 rounded-lg bg-accent" />
          <div className="relative grid size-52 shrink-0 place-items-center rounded-full border-[9px] border-neutral-700 bg-[#101010] text-white shadow-xl">
            <svg viewBox="0 0 100 100" className="absolute size-full -rotate-90" aria-hidden="true">
              <circle cx="50" cy="50" r="44" stroke="#333" strokeWidth="3" fill="none" />
              {level !== undefined && (
                <circle
                  cx="50"
                  cy="50"
                  r="44"
                  pathLength="100"
                  strokeDasharray={level + " 100"}
                  strokeLinecap="round"
                  stroke="currentColor"
                  className="text-accent"
                  strokeWidth="3"
                  fill="none"
                />
              )}
            </svg>
            <div className="text-center">
              <p className="text-4xl font-medium tracking-tight">
                {level === undefined ? "—" : level + "%"}
              </p>
              <p className="font-mono text-xs uppercase tracking-widest text-neutral-300">Batterie</p>
            </div>
          </div>
        </div>
        <span className="flex items-center gap-2 text-sm">
          <span className="size-2 rounded-full bg-green-700" /> Connectée
        </span>
      </div>
      <div className="card self-start space-y-6">
        <div className="row">
          <h2 className="title">Informations</h2>
          <button
            aria-label="Actualiser la montre"
            className="round bg-tile"
            disabled={busy}
            onClick={async () => {
              setBusy(true)
              try {
                await watches.refresh(watch.source)
              } finally {
                setBusy(false)
              }
            }}
          >
            <RefreshCw className={busy ? "animate-spin" : ""} size={19} />
          </button>
        </div>
        <div className="row">
          <span className="text-soft">Firmware</span>
          <span className="break-all font-mono">{watch.firmware || "—"}</span>
        </div>
        <p className="text-sm leading-relaxed text-soft">
          Lecture seule. La montre partage uniquement les informations qu’elle expose via les services
          Bluetooth standard.
        </p>
      </div>
    </section>
  )
}
