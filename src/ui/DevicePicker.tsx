import { useEffect, useLayoutEffect, useRef, useState } from "react"
import {
  ArrowLeft,
  ArrowUpRight,
  Bluetooth,
  BluetoothSearching,
  ChevronRight,
  Earbuds,
  Headphones,
  LoaderCircle,
  Search,
  Speaker,
  Watch as WatchIcon,
} from "lucide-react"
import { identify } from "../device/fastPair"
import { photo, thumbnail } from "../device/images"
import { catalogue, devices, revisions, profile, type Model } from "../device/models"
import type { Device } from "../device/useDevice"
import { watchModels } from "../device/watchModels"
import type { Watches } from "../device/useWatches"
import { Watch } from "./Watch"
import { ProductStage, ProductTile } from "./Graphics"

const categories = ["Écouteurs", "Casques", "Montres CMF", "Enceintes"]
const categoryIcons = [Earbuds, Headphones, WatchIcon, Speaker]
const normalize = (value: string) =>
  value
    .normalize("NFD")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")

export function DevicePicker({
  device,
  modelLink,
  addWatch,
}: {
  device: Device
  modelLink: Model | null
  addWatch: Watches["add"]
}) {
  const { draft: model, status, finish: product } = device
  const [detail, setDetail] = useState(!!modelLink)
  const screen = useRef<HTMLDivElement>(null)
  const listPosition = useRef(0)
  useLayoutEffect(() => {
    const dialog = screen.current?.closest("dialog")
    if (!dialog) return
    dialog.scrollTop = detail ? 0 : listPosition.current
    if (detail) screen.current?.querySelector("h3")?.focus({ preventScroll: true })
  }, [detail])

  function showDetail() {
    listPosition.current = screen.current?.closest("dialog")?.scrollTop ?? 0
    setDetail(true)
  }

  useEffect(() => {
    if (modelLink && modelLink !== model) device.select(modelLink)
  }, [modelLink])
  const [category, setCategory] = useState(categories[0])
  const [query, setQuery] = useState("")
  const [error, setError] = useState("")
  const [scanning, setScanning] = useState(false)
  const scan = useRef<AbortController | null>(null)
  useEffect(() => () => scan.current?.abort(), [])

  async function discover() {
    const controller = new AbortController()
    scan.current = controller
    setError("")
    setScanning(true)
    try {
      const result = await identify(controller.signal)
      if (controller.signal.aborted) return
      device.select(result.model, result)
      showDetail()
    } catch (e) {
      if (controller.signal.aborted || (e instanceof DOMException && e.name === "NotFoundError")) return
      setError(
        e instanceof Error && !(e instanceof DOMException)
          ? e.message
          : "Identification indisponible. Choisissez votre modèle ci-dessous.",
      )
    } finally {
      setScanning(false)
    }
  }

  const search = normalize(query)
  const revision = revisions[model]?.toLowerCase() === search ? revisions[model] : undefined
  const { essentialStores, experimental } = profile(model)
  const known = localStorage.getItem("lastConnectedModel") === model
  if (detail)
    return (
      <div
        ref={screen}
        className="flex flex-col gap-4 max-sm:min-h-[calc(92dvh-116px-env(safe-area-inset-bottom))]"
      >
        <button
          className="flex min-h-11 items-center gap-2 self-start text-sm text-soft hover:text-ink"
          onClick={() => setDetail(false)}
        >
          <ArrowLeft size={18} /> Tous les appareils
        </button>
        <div className="flex flex-1 flex-col justify-center gap-4">
          <div className="product relative isolate text-center max-sm:bg-none! sm:rounded-3xl sm:p-4 sm:text-[#141416]">
            <div className="dots absolute inset-0 -z-10 opacity-60 max-sm:hidden" />
            <div className="max-sm:[&>div]:h-[clamp(132px,46dvh-120px,300px)]">
              <ProductStage src={product?.image ?? photo(model)} compact />
            </div>
            <h3 tabIndex={-1} className="title mt-2 outline-none! max-sm:text-3xl">
              {devices[model]}
            </h3>
            <p className="mt-1 font-mono text-sm text-soft sm:text-black/70">
              {product ? product.color + " · " : ""}
              {revision ?? model}
            </p>
          </div>
          {essentialStores ? (
            <div className="space-y-3 text-center">
              <p className="text-sm leading-relaxed text-soft">
                Associez vos Ear (note) dans l’application Essential de Nothing pour enregistrer et
                retrouver vos notes.
              </p>
              <div className="flex flex-wrap justify-center gap-2">
                {essentialStores.map(([store, url]) => (
                  <a
                    key={store}
                    className="pill inline-flex min-h-11 items-center gap-2 bg-ink text-page"
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {store} <ArrowUpRight size={16} aria-hidden />
                  </a>
                ))}
              </div>
            </div>
          ) : (
            <>
              {experimental && (
                <p className="text-sm text-soft max-sm:text-center">
                  Profil expérimental · La connexion et les commandes restent à confirmer sur ce modèle.
                </p>
              )}
              <p className="text-sm leading-relaxed text-soft max-sm:mx-auto max-sm:max-w-xs max-sm:text-center max-sm:text-balance">
                {device.detected
                  ? "Vérifiez que ce modèle correspond à l’appareil déjà autorisé."
                  : "Associez l’appareil en Bluetooth, puis sélectionnez-le dans le navigateur."}
              </p>
            </>
          )}
        </div>
        <div className="space-y-2">
          {essentialStores && (
            <p className="text-center text-xs leading-relaxed text-soft">
              Essai web en lecture seule · Batterie et version si disponibles. Aucun accès aux notes.
            </p>
          )}
          <button
            disabled={!navigator.serial}
            className={
              "pill flex min-h-12 w-full items-center justify-center gap-2 max-sm:min-h-14 max-sm:text-base " +
              (essentialStores ? "bg-tile" : "bg-ink text-page")
            }
            onClick={modelLink && !known ? device.chooseAnother : device.connect}
          >
            <Bluetooth size={20} aria-hidden="true" />
            {essentialStores ? "Tester la lecture Bluetooth" : "Connecter"}
          </button>
          {device.detected && (
            <button className="pill w-full" onClick={device.chooseAnother}>
              Choisir un autre appareil
            </button>
          )}
          {!navigator.serial && (
            <p className="text-center text-sm text-soft">Utilisez Chrome sur ordinateur ou Android.</p>
          )}
        </div>
      </div>
    )

  const matchingWatches = watchModels.filter((m) =>
    search
      ? [m.name, m.id, m.code, "Montres CMF"].some((s) => normalize(s).includes(search))
      : category === categories[2],
  )
  const watch = matchingWatches.length > 0
  const results = catalogue.flatMap(({ name, models }) => {
    const [primary] = models
    const family = categories[name.includes("Headphone") ? 1 : name.includes("Speaker") ? 3 : 0]
    if (!search) return category === family ? [primary] : []
    if (normalize(family).startsWith(search) && search.length >= 3) return [primary]
    const label = normalize(name.startsWith("CMF") ? name : "Nothing " + name)
    const match = models.find(
      (id) => (label + normalize(id)).includes(search) || revisions[id]?.toLowerCase() === search,
    )
    return match ? [match] : []
  })

  return (
    <div ref={screen} className="flex min-w-0 flex-col gap-4">
      {status !== "demo" && !watch && !search && (
        <button
          className="row group w-full rounded-3xl bg-tile p-4 text-left enabled:hover:brightness-110 max-sm:p-3 max-[340px]:gap-2"
          disabled={!navigator.serial}
          onClick={() => (scanning ? scan.current?.abort() : discover())}
        >
          <span className="grid size-11 shrink-0 place-items-center rounded-full bg-accent text-white">
            {scanning ? <LoaderCircle className="animate-spin" /> : <BluetoothSearching size={22} />}
          </span>
          <span className="flex-1">
            <span className="block font-medium max-[360px]:text-[15px]">
              {scanning ? "Recherche en cours…" : "Détecter par Bluetooth"}
            </span>
            <span className="mt-0.5 block text-xs text-soft">
              {scanning
                ? "Annuler la recherche"
                : navigator.serial
                  ? "Trouver le modèle et la couleur"
                  : "Ouvrez cette page dans Chrome"}
            </span>
          </span>
          <ChevronRight
            className="shrink-0 text-soft transition-transform group-enabled:group-hover:translate-x-1"
            size={18}
          />
        </button>
      )}
      {error && !watch && !search && (
        <p role="alert" className="text-sm text-soft">
          {error}
        </p>
      )}
      {!watch && !search && device.detected && !known && (
        <p className="text-sm text-soft">Appareil autorisé. Confirmez son modèle ci-dessous.</p>
      )}
      {!watch && !search && device.detected && known && (
        <button
          disabled={scanning}
          onClick={showDetail}
          className="row w-full rounded-3xl border border-soft/30 p-3 text-left"
        >
          <img className="size-14 object-contain" src={product?.image ?? photo(model)} alt="" />
          <span className="flex-1">
            {devices[model]}
            <span className="block text-xs text-soft">Appareil autorisé</span>
          </span>
          <ChevronRight size={18} />
        </button>
      )}
      <fieldset disabled={scanning} className="min-w-0 space-y-4 max-sm:order-first">
        <label className="flex items-center gap-3 rounded-full bg-page px-4 py-3 text-soft focus-within:ring-2 focus-within:ring-accent">
          <Search size={18} />
          <input
            type="search"
            aria-label="Rechercher un modèle"
            className="min-w-0 flex-1 bg-transparent text-ink placeholder:text-soft outline-none! sm:text-sm"
            placeholder="Rechercher un modèle"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        {!search && (
          <div className="grid grid-cols-[1fr_1fr_1.2fr_1fr] gap-1 sm:grid-cols-4 sm:rounded-[24px] sm:bg-page sm:p-1">
            {categories.map((name, i) => {
              const Icon = categoryIcons[i]
              return (
                <button
                  key={name}
                  onClick={() => setCategory(name)}
                  aria-pressed={category === name}
                  className="relative flex min-h-10 flex-col items-center justify-center gap-1.5 text-xs font-medium text-soft hover:text-ink max-sm:pb-3 max-sm:tracking-tight max-sm:aria-pressed:text-ink max-[355px]:text-[11px] sm:flex-row sm:rounded-full sm:px-1 sm:text-sm sm:aria-pressed:bg-ink sm:aria-pressed:text-page"
                >
                  <Icon size={16} className="max-sm:size-6" strokeWidth={1.7} />
                  {name}
                  {name === category && (
                    <span
                      aria-hidden="true"
                      className="absolute bottom-0 h-[3px] w-5 rounded-full bg-accent sm:hidden"
                    />
                  )}
                </button>
              )
            })}
          </div>
        )}
      </fieldset>
      <fieldset disabled={scanning} className="min-w-0 space-y-4">
        {watch && <Watch models={matchingWatches} add={addWatch} />}
        {results.length ? (
          <div className="grid grid-cols-2 gap-2.5 min-[460px]:grid-cols-3 sm:max-h-[min(42dvh,368px)] sm:grid-cols-4 sm:gap-2 sm:overflow-y-auto sm:overscroll-contain sm:[scrollbar-width:thin]">
            {results.map((id) => (
              <ProductTile
                key={id}
                src={thumbnail(id)}
                name={devices[id]}
                code={revisions[id]?.toLowerCase() === search ? revisions[id]! : id}
                select={() => {
                  device.select(id)
                  showDetail()
                }}
              />
            ))}
          </div>
        ) : (
          !watch && (
            <div className="space-y-3 py-6 text-center">
              <p className="text-sm text-soft" role="status">
                Aucun modèle trouvé.
              </p>
              <button className="pill" onClick={() => setQuery("")}>
                Effacer la recherche
              </button>
            </div>
          )
        )}
      </fieldset>
    </div>
  )
}
