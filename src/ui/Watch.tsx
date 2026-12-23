import { LivePulse } from "./LivePulse"
import { WatchChannels } from "./WatchChannels"
import { lazy, Suspense, useEffect, useRef, useState } from "react"
import { BluetoothOff, BluetoothSearching, RefreshCw, Watch as WatchIcon } from "lucide-react"
import type { Watches, WatchInfo } from "../device/useWatches"
import { watchIdentity, type WatchModel } from "../device/watchModels"

const CmfPanel = lazy(() => import("./CmfPanel"))
const Activity = lazy(() => import("./Activity"))
function WatchFiles({ model }: { model?: WatchModel }) {
  const [open, setOpen] = useState(false)
  return (
    <details
      className={model ? "card" : "rounded-3xl bg-tile px-5 py-4"}
      onToggle={(e) => setOpen(e.currentTarget.open)}
    >
      <summary className="cursor-pointer font-medium">Activité · Fichiers locaux</summary>
      {open && (
        <Suspense fallback={<p>Ouverture…</p>}>
          <Activity d398={!model || model.id === "D398"} />
        </Suspense>
      )}
    </details>
  )
}
const DialEditor = lazy(() => import("./DialEditor"))
function Dial({ model }: { model?: WatchModel }) {
  const [open, setOpen] = useState(false)
  return (
    <details
      className={model ? "card" : "rounded-3xl bg-tile px-5 py-4"}
      onToggle={(e) => setOpen(e.currentTarget.open)}
    >
      <summary className="cursor-pointer font-medium">Créer un cadran photo</summary>
      {open && (
        <Suspense fallback={<p>Ouverture…</p>}>
          <DialEditor model={model} />
        </Suspense>
      )}
    </details>
  )
}

export function Watch({ add, models }: { add: Watches["add"]; models: readonly WatchModel[] }) {
  const [known, setKnown] = useState<BluetoothDevice[]>([])
  const [pending, setPending] = useState(false)
  const [error, setError] = useState("")
  const operation = useRef<AbortController | null>(null)
  useEffect(() => {
    void navigator.bluetooth
      ?.getDevices?.()
      .then(setKnown)
      .catch(() => {})
    return () => operation.current?.abort()
  }, [])
  async function pair(model?: WatchModel, source?: BluetoothDevice) {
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
      await add(controller.signal, model, source)
    } catch (error) {
      if (
        !controller.signal.aborted &&
        !(error instanceof DOMException && error.name === "NotFoundError")
      )
        setError(
          error instanceof Error && error.message === "model"
            ? "La référence ne correspond pas. Utilisez « Choisir une montre » pour détecter le modèle."
            : "Connexion impossible. Réveillez la montre et vérifiez le Bluetooth.",
        )
    } finally {
      clearTimeout(timer)
      if (!controller.signal.aborted) setPending(false)
    }
  }
  return (
    <fieldset disabled={pending} className="min-w-0 space-y-3 text-sm">
      {known
        .filter((source) =>
          models.some((model) => model.id === watchIdentity(source.name ?? "")?.model.id),
        )
        .map((source) => (
          <button
            key={source.id}
            onClick={() => pair(undefined, source)}
            className="row w-full rounded-2xl bg-tile px-4 py-3 text-left"
          >
            <span className="break-all">{source.name}</span>
            <span className="shrink-0 text-xs text-soft">Déjà autorisée</span>
          </button>
        ))}
      <div className="grid grid-cols-3 gap-2">
        {models.map((m) => (
          <button
            key={m.id}
            onClick={() => pair(m)}
            aria-label={m.name + " " + m.id}
            className="group flex flex-col items-center rounded-3xl bg-tile px-1 py-3 hover:brightness-110"
          >
            <img
              src={m.image}
              alt=""
              className="mb-2 h-24 w-full object-contain drop-shadow-lg motion-safe:transition-transform group-hover:scale-105"
            />
            <span className="grid h-10 place-items-center text-balance text-xs font-medium sm:text-sm">
              {m.name.replace("CMF ", "")}
            </span>
            <span className="font-mono text-[11px] text-soft">{m.id}</span>
          </button>
        ))}
      </div>
      <button
        className="pill flex w-full items-center justify-center gap-2 bg-ink text-page"
        onClick={() => pair()}
      >
        <BluetoothSearching size={18} />
        {pending ? "Connexion…" : "Choisir une montre"}
      </button>
      <p className="text-center text-xs text-soft">Aucune mesure de santé à la connexion</p>
      {error && (
        <p role="alert" className="text-soft">
          {error}
        </p>
      )}
      <WatchFiles
        model={models.length === 1 ? models[0] : undefined}
        key={"data" + models.map((m) => m.id).join()}
      />
      <Dial model={models.length === 1 ? models[0] : undefined} key={models.map((m) => m.id).join()} />
    </fieldset>
  )
}

export function WatchDashboard({ watch, watches }: { watch: WatchInfo; watches: Watches }) {
  const [busy, setBusy] = useState(false)
  const [advanced, setAdvanced] = useState(false)
  const { level, model } = watch
  const rows = [
    ["Nom Bluetooth", watch.name],
    ["Référence", model?.id],
    ["Écran", model?.display],
    ["Firmware", watch.firmware || "—"],
    ["Matériel", watch.hardware],
    ["Logiciel", watch.software && watch.software !== watch.firmware ? watch.software : undefined],
  ]
  return (
    <section className="grid gap-4 md:grid-cols-[1.14fr_1fr] lg:gap-5">
      <div className="card product relative isolate flex min-w-0 flex-col items-center justify-between overflow-hidden text-[#121213]">
        <div className="dots absolute inset-0 -z-10" />
        <div className="row w-full">
          <div className="min-w-0">
            <h1 className="title break-words">{model?.name ?? watch.name}</h1>
            <p className="mt-2 flex items-center gap-2 text-sm text-black/65">
              <span className="size-2 rounded-full bg-green-700" /> Connectée
            </p>
          </div>
          <button
            className="round shrink-0 bg-black text-white"
            aria-label="Déconnecter la montre"
            onClick={() => watches.remove(watch.source)}
          >
            <BluetoothOff size={20} />
          </button>
        </div>
        {watch.image ? (
          <img
            src={watch.image}
            alt={model?.name}
            className="my-7 h-60 w-full object-contain drop-shadow-[0_20px_16px_#0003] sm:h-80"
          />
        ) : (
          <WatchIcon size={64} className="my-12" />
        )}
        <div className="row w-full border-t border-black/10 pt-5">
          <div className="text-sm">
            Batterie
            <p className="text-xs text-black/60">
              {watch.live ? "En direct" : level === undefined ? "Non communiquée" : "Dernière lecture"}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <div className="flex gap-1" aria-hidden="true">
              {Array.from({ length: 10 }, (_, i) => (
                <span
                  key={i}
                  className={
                    "h-5 w-1.5 rounded-full " +
                    (level !== undefined && i * 10 < level
                      ? level <= 15
                        ? "bg-accent"
                        : "bg-black"
                      : "bg-black/15")
                  }
                />
              ))}
            </div>
            <strong className="text-2xl font-medium tabular-nums">
              {level === undefined ? "—" : level + "%"}
            </strong>
          </div>
        </div>
      </div>
      <div className="grid min-w-0 content-start gap-4 lg:gap-5">
        <div className="card">
          <div className="row mb-3">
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
          <dl className="divide-y divide-soft/15">
            {rows.map(([key, value]) =>
              value ? (
                <div className="row py-3 text-sm" key={key}>
                  <dt className="shrink-0 text-soft">{key}</dt>
                  <dd className="break-all text-right">{value}</dd>
                </div>
              ) : null,
            )}
          </dl>
          <p className="mt-3 text-xs leading-relaxed text-soft">
            {watch.vendor
              ? "Service CMF détecté. Accès avancé avec votre clé d’association."
              : "Lecture des services Bluetooth standard uniquement."}
            {model && !watch.color && " Coloris illustratif."}
          </p>
        </div>
        {model && watch.vendor && (
          <details className="card" onToggle={(e) => setAdvanced(e.currentTarget.open)}>
            <summary className="cursor-pointer font-medium">Commandes CMF · Expérimental</summary>
            {advanced && (
              <Suspense fallback={<p>Ouverture…</p>}>
                <CmfPanel server={watch.server} id={model.id} key={watch.source.id + model.id} />
              </Suspense>
            )}
          </details>
        )}
        <WatchFiles model={model} key={watch.source.id + "-files"} />
        <LivePulse source={watch.server} key={watch.source.id + "-pulse"} />
        {model && <Dial model={model} key={watch.source.id + "-dial"} />}
        <WatchChannels watch={watch} key={watch.source.id} />
      </div>
    </section>
  )
}
