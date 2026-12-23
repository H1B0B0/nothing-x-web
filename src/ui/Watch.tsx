import { hasPairing } from "../device/cmf/pairStore"
import type { AudioDevice } from "../device/useSessions"
import { RowTitle } from "./CmfNavigation"
import { ProductTile } from "./Graphics"
import { LivePulse } from "./LivePulse"
import { WatchChannels } from "./WatchChannels"
import { lazy, Suspense, useEffect, useRef, useState } from "react"
import {
  Activity as Pulse,
  ImagePlus,
  SlidersHorizontal,
  BluetoothOff,
  ChartNoAxesCombined,
  ChevronRight,
  BluetoothSearching,
  LoaderCircle,
  CircleHelp,
  RefreshCw,
  Watch as WatchIcon,
} from "lucide-react"
import type { Watches, WatchInfo } from "../device/useWatches"
import type { WatchModel } from "../device/watchModels"
import { useKnownWatches } from "../device/useKnownWatches"

const CmfPanel = lazy(() => import("./CmfPanel"))
const Activity = lazy(() => import("./Activity"))
function WatchFiles({ model }: { model?: WatchModel }) {
  const [open, setOpen] = useState(false)
  return (
    <details
      className={model ? "card py-4 sm:py-4" : "rounded-3xl bg-tile px-5 py-4"}
      onToggle={(e) => setOpen(e.currentTarget.open)}
    >
      <RowTitle icon={Pulse}>Activité · Fichiers locaux</RowTitle>
      {open && (
        <Suspense fallback={<p>Ouverture…</p>}>
          <Activity model={model} />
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
      className={model ? "card py-4 sm:py-4" : "rounded-3xl bg-tile px-5 py-4"}
      onToggle={(e) => setOpen(e.currentTarget.open)}
    >
      <RowTitle icon={ImagePlus}>Créer un cadran photo</RowTitle>
      {open && (
        <Suspense fallback={<p>Ouverture…</p>}>
          <DialEditor model={model} />
        </Suspense>
      )}
    </details>
  )
}

export function Watch({ add, models }: { add: Watches["add"]; models: readonly WatchModel[] }) {
  const bluetooth = window.isSecureContext && !!navigator.bluetooth?.requestDevice
  const [pending, setPending] = useState<"search" | "connect" | null>(null)
  const known = useKnownWatches(bluetooth && !pending)
  const [error, setError] = useState("")
  const [target, setTarget] = useState<WatchModel>()
  const help = useRef<HTMLDetailsElement>(null)
  const operation = useRef<AbortController | null>(null)
  useEffect(() => () => operation.current?.abort(), [])
  function choose(model: WatchModel) {
    const matches = known.filter((entry) => entry.model === model)
    void pair(model, matches.length === 1 ? matches[0].source : undefined)
  }
  function showHelp() {
    if (help.current) help.current.open = true
  }
  async function pair(model?: WatchModel, source?: BluetoothDevice | "all") {
    if (!navigator.bluetooth) return setError("Web Bluetooth est indisponible dans ce navigateur.")
    setPending("search")
    setError("")
    setTarget(model)
    const controller = new AbortController()
    operation.current = controller
    let timer: number | undefined
    controller.signal.addEventListener("abort", () => clearTimeout(timer), { once: true })
    try {
      await add(controller.signal, model, source, () => {
        // The user can spend as long as needed in the browser's Bluetooth picker.
        setPending("connect")
        timer = window.setTimeout(() => {
          controller.abort()
          setError("Délai dépassé. Vérifiez la connexion de la montre.")
          showHelp()
          setPending(null)
        }, 25_000)
      })
    } catch (error) {
      if (controller.signal.aborted) return
      showHelp()
      // Dismissing an empty chooser and cancelling deliberately both yield NotFoundError.
      if (error instanceof DOMException && error.name === "NotFoundError") return
      if (error instanceof Error && error.message === "model")
        setError(
          "La référence ne correspond pas. Utilisez « Rechercher à proximité » pour détecter le modèle.",
        )
      else if (error instanceof Error && error.message === "unrecognized")
        setError("Impossible d’identifier une montre CMF compatible. Connexion fermée.")
      else if (
        error instanceof DOMException &&
        ["NotAllowedError", "SecurityError"].includes(error.name)
      )
        setError("Accès Bluetooth refusé. Vérifiez les autorisations de Chrome et du site.")
      else setError("Connexion impossible. Réveillez la montre et vérifiez le Bluetooth.")
    } finally {
      clearTimeout(timer)
      if (!controller.signal.aborted) setPending(null)
    }
  }
  const retryModel =
    target && models.includes(target) ? target : models.length === 1 ? models[0] : undefined
  return (
    <fieldset disabled={!!pending} className="min-w-0 space-y-3 text-sm">
      {!bluetooth && (
        <p role="status" className="rounded-2xl bg-tile p-4 text-sm leading-relaxed">
          {!window.isSecureContext
            ? "Ouvrez cette page en HTTPS pour connecter une montre."
            : "Ce navigateur ne propose pas la connexion Bluetooth. Ouvrez cette page dans Chrome sur Android, macOS ou Windows. Aucune installation de Nothing X Web requise."}
        </p>
      )}
      <fieldset disabled={!bluetooth} className="min-w-0 space-y-3">
        <button
          className="pill flex min-h-14 w-full items-center justify-center gap-2 bg-ink text-base text-page"
          onClick={() => pair()}
        >
          {pending ? (
            <LoaderCircle size={20} className="motion-safe:animate-spin" aria-hidden />
          ) : (
            <BluetoothSearching size={20} aria-hidden />
          )}
          {pending === "connect" ? "Connexion…" : pending ? "Recherche…" : "Rechercher à proximité"}
        </button>
        {bluetooth && (
          <p role="status" className="mx-auto max-w-xs text-center text-sm leading-relaxed text-soft">
            {pending === "connect"
              ? "Gardez la montre à proximité et confirmez si une demande apparaît."
              : "Réveillez votre montre, puis sélectionnez-la dans la liste Bluetooth."}
          </p>
        )}
        {known
          .filter(({ model }) => models.includes(model))
          .map(({ source, model, image, nearby }) => (
            <button
              key={source.id}
              onClick={() => pair(model, source)}
              className="row w-full rounded-3xl bg-tile px-4 py-3 text-left enabled:hover:brightness-110"
            >
              <img src={image} alt="" className="size-12 shrink-0 object-contain" />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{source.name}</span>
                <span className="mt-1 flex items-center gap-1.5 text-xs text-soft" aria-live="polite">
                  {nearby && <span className="size-1.5 rounded-full bg-accent" aria-hidden />}
                  {nearby ? "À proximité" : "Déjà autorisée"}
                </span>
              </span>
              <ChevronRight className="shrink-0 text-soft" size={18} aria-hidden />
            </button>
          ))}
        <p className="pt-1 text-xs font-medium text-soft">Par modèle</p>
        <div className="grid grid-cols-3 gap-2">
          {models.map((m) => (
            <ProductTile key={m.id} name={m.name} code={m.id} src={m.image} select={() => choose(m)} />
          ))}
        </div>
      </fieldset>
      {bluetooth && (
        <p className="text-center text-xs text-soft">Aucune mesure de santé à la connexion</p>
      )}
      {error && (
        <p role="alert" className="text-soft">
          {error}
        </p>
      )}
      {bluetooth && (
        <details
          ref={help}
          className="scroll-mb-4 rounded-3xl bg-tile px-5 py-3"
          onToggle={(e) => {
            if (e.currentTarget.open) e.currentTarget.scrollIntoView({ block: "nearest" })
          }}
        >
          <RowTitle icon={CircleHelp}>Montre introuvable ?</RowTitle>
          <div className="space-y-3 pb-1 pt-2 leading-relaxed text-soft">
            <p>
              Réveillez la montre. Si Nothing X ou CMF Watch la garde connectée, fermez temporairement
              l’application sans dissocier la montre.
            </p>
            <p>Sur Android, vérifiez l’autorisation « Appareils à proximité » de Chrome.</p>
            <p>
              Dans la liste élargie, sélectionnez uniquement votre {retryModel?.name ?? "montre CMF"}.
            </p>
            <button
              className="pill min-h-12 w-full bg-page text-ink"
              onClick={() => pair(retryModel, "all")}
            >
              Afficher tous les appareils Bluetooth
            </button>
          </div>
        </details>
      )}
      <WatchFiles
        model={models.length === 1 ? models[0] : undefined}
        key={"data" + models.map((m) => m.id).join()}
      />
      <Dial model={models.length === 1 ? models[0] : undefined} key={models.map((m) => m.id).join()} />
    </fieldset>
  )
}

export function WatchDashboard({
  watch,
  watches,
  audio,
  automatic,
}: {
  automatic: boolean
  watch: WatchInfo
  watches: Watches
  audio: AudioDevice[]
}) {
  const [busy, setBusy] = useState(false)
  const [panel, setPanel] = useState<"closed" | "open" | "folded">("closed")
  const [autoOpen, setAutoOpen] = useState(false)
  const commands = useRef<HTMLDetailsElement>(null)
  const [dashboard, setDashboard] = useState<HTMLDivElement | null>(null)
  const [healthRequest, setHealthRequest] = useState(0)
  const [paired, setPaired] = useState<boolean | null>()
  const canPair = watch.vendor && watch.model?.id === "D398"
  useEffect(() => {
    if (!canPair) return
    let stale = false
    void hasPairing(watch.source.id)
      .catch(() => null)
      .then((value) => {
        if (stale) return
        setPaired(value)
        watch.sessionPolicy.paired = value === true
        // Only a previously stored association for this exact device can auto-open.
        // Saving a first pairing already opens its session.
        if (value && automatic && !watch.sessionPolicy.paused && commands.current) {
          setAutoOpen(true)
          commands.current.open = true
        }
      })
    return () => {
      stale = true
    }
  }, [canPair, watch.source.id, automatic, watch.sessionPolicy])
  function openControls(health: boolean) {
    if (!commands.current) return
    commands.current.open = true
    if (health) setHealthRequest((n) => n + 1)
    commands.current.querySelector("summary")?.focus({ preventScroll: true })
    commands.current.scrollIntoView({ block: "start" })
  }
  const [sessionOpen, setSessionOpen] = useState<"saved" | "manual" | false>(false)
  const [sessionLevel, setSessionLevel] = useState<number>()
  const { model } = watch
  const d398 = model?.id === "D398"
  const partial = d398 && sessionOpen && sessionLevel === undefined
  // A D398 can keep notifying a bogus 100% via the standard battery service.
  const level = sessionLevel ?? (d398 && (sessionOpen || watch.level === 100) ? undefined : watch.level)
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
      <div className="card product relative isolate flex min-w-0 flex-col md:sticky md:top-6 md:self-start items-center justify-between overflow-hidden text-[#121213] max-sm:bg-none! max-sm:bg-transparent! max-sm:rounded-none max-sm:px-2 max-sm:pb-2 max-sm:pt-0 max-sm:text-ink">
        <div className="dots absolute inset-0 -z-10 max-sm:hidden" />
        <div className="row relative w-full max-sm:justify-center max-sm:px-10">
          <div className="min-w-0 max-sm:text-center">
            <h1 className="title break-words max-sm:text-[23px]">{model?.name ?? watch.name}</h1>
            <p className="mt-2 flex items-center gap-2 text-sm text-black/65 max-sm:mt-1 max-sm:justify-center max-sm:text-soft">
              <span
                className={
                  "size-2 rounded-full " +
                  (partial ? "bg-amber-500" : "bg-green-700 max-sm:bg-emerald-500")
                }
              />
              {partial
                ? "Bluetooth · Accès partiel"
                : sessionOpen
                  ? "Session CMF ouverte"
                  : "Bluetooth connecté"}
            </p>
          </div>
          <button
            className="round shrink-0 bg-black text-white max-sm:absolute max-sm:-right-2 max-sm:top-1 max-sm:bg-transparent max-sm:text-soft"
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
            className="my-3 h-[clamp(118px,20svh,210px)] w-full object-contain sm:my-7 drop-shadow-[0_20px_16px_#0003] sm:h-80 xl:h-96"
          />
        ) : (
          <WatchIcon size={64} className="my-12" />
        )}
        <div className="row w-full sm:border-t sm:border-black/10 sm:pt-5">
          <div className="text-sm">
            Batterie
            <p className="text-xs text-black/60 max-sm:text-soft">
              {sessionLevel !== undefined
                ? "Dernière lecture CMF"
                : level === undefined
                  ? d398 && watch.level !== undefined
                    ? "En attente de la montre"
                    : "Non communiquée"
                  : d398
                    ? "Bluetooth · non confirmé"
                    : "Lecture Bluetooth"}
            </p>
          </div>
          <div className="flex items-center gap-3">
            {level !== undefined && (
              <div className="flex gap-1" aria-hidden="true">
                {Array.from({ length: 10 }, (_, i) => (
                  <span
                    key={i}
                    className={
                      "h-5 w-1.5 rounded-full " +
                      (i * 10 < level
                        ? level <= 15
                          ? "bg-accent"
                          : "bg-black max-sm:bg-ink"
                        : "bg-black/15 max-sm:bg-ink/15")
                    }
                  />
                ))}
              </div>
            )}
            <strong className="text-2xl font-medium tabular-nums">
              {level === undefined ? "—" : level + "%"}
            </strong>
          </div>
        </div>
      </div>
      <div className="grid min-w-0 content-start gap-3">
        {canPair && panel !== "open" && !sessionOpen && paired != null && (
          <section className="card space-y-3 max-sm:px-5 max-sm:py-4">
            <div className="flex items-center gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-tile">
                <WatchIcon size={20} aria-hidden />
              </span>
              <div>
                <h2 className="font-medium">{paired ? "Montre associée ici" : "Jumelage CMF"}</h2>
                <p className="mt-1 text-xs leading-relaxed text-soft">
                  {paired
                    ? "Retrouvez vos réglages et vos mesures."
                    : "Confirmez au poignet pour accéder à vos mesures et réglages."}
                </p>
              </div>
            </div>
            <button onClick={() => openControls(false)} className="pill w-full bg-ink text-page">
              {paired ? "Accéder à ma montre" : "Associer ma montre"}
            </button>
          </section>
        )}
        {!(canPair && sessionOpen && watch.pulseService === false) && (
          <LivePulse
            advertised={watch.pulseService}
            source={watch.server}
            cmf={watch.vendor && !!model}
            onOpenCmf={canPair ? () => openControls(true) : undefined}
          />
        )}
        {model && watch.vendor && (
          <section className="card space-y-3 py-4 max-sm:px-5 sm:py-5">
            <button
              onClick={() => openControls(true)}
              className="row min-h-12 w-full text-left"
              aria-label="Santé CMF · Mes mesures et réglages"
            >
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-tile">
                <ChartNoAxesCombined aria-hidden size={21} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-medium">Mes mesures</span>
                <span className="text-xs text-soft">Activité, sommeil et suivi cardiaque</span>
              </span>
              <ChevronRight className="shrink-0 text-soft" size={18} aria-hidden />
            </button>
            <div ref={setDashboard} className="scroll-mt-5 space-y-3 text-sm empty:hidden" />
          </section>
        )}
        {model && watch.vendor && (
          <details
            ref={commands}
            className="card scroll-mt-4 py-4 sm:py-4"
            onToggle={(e) => {
              if (e.currentTarget.open) {
                setPanel("open")
              } else if (sessionOpen === "saved") {
                // Keep the dashboard and active saved session mounted together.
                setPanel("folded")
              } else {
                setPanel("closed")
                watch.sessionPolicy.paused = true
                setHealthRequest(0)
                setAutoOpen(false)
              }
            }}
          >
            <RowTitle icon={SlidersHorizontal}>Réglages CMF</RowTitle>
            {panel !== "closed" && (
              <Suspense fallback={<p>Ouverture…</p>}>
                <CmfPanel
                  deviceId={watch.source.id}
                  image={watch.image}
                  paired={paired}
                  expanded={panel === "open"}
                  autoOpen={autoOpen}
                  automatic={automatic}
                  policy={watch.sessionPolicy}
                  setPaired={(value) => {
                    watch.sessionPolicy.paired = value
                    setPaired(value)
                  }}
                  healthRequest={healthRequest}
                  reportLevel={setSessionLevel}
                  bluetoothLevel={watch.level}
                  reportOpen={setSessionOpen}
                  dashboard={dashboard}
                  audio={audio}
                  server={watch.server}
                  id={model.id}
                  key={watch.source.id + model.id}
                />
              </Suspense>
            )}
          </details>
        )}
        {model && <Dial model={model} key={watch.source.id + "-dial"} />}
        <WatchFiles model={model} key={watch.source.id + "-files"} />
        <WatchChannels watch={watch} key={watch.source.id} />
        <div className="card max-sm:px-5 max-sm:py-4">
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
            {canPair
              ? paired
                ? "Jumelage enregistré dans ce navigateur."
                : "Connexion Bluetooth établie. Jumelage CMF distinct."
              : watch.vendor
                ? "Service CMF détecté. Accès avancé avec votre clé d’association."
                : "Lecture des services Bluetooth standard uniquement."}
            {model && !watch.color && " Coloris illustratif."}
          </p>
        </div>
      </div>
    </section>
  )
}
