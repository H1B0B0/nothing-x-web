import { useEffect, useRef, useState } from "react"
import {
  ArrowLeft,
  BluetoothSearching,
  ChevronRight,
  LoaderCircle,
  Search,
  Watch as WatchIcon,
} from "lucide-react"
import { identify } from "../device/fastPair"
import { photo, thumbnail } from "../device/images"
import { catalogue, devices, revisions, profile, type Model } from "../device/models"
import type { Device } from "../device/useDevice"
import { watchModels } from "../device/watchModels"
import type { Watches } from "../device/useWatches"
import { Watch } from "./Watch"

const categories = ["Écouteurs", "Casques", "Montres CMF", "Enceintes"]
const normalize = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, "")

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
      setDetail(true)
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

  const known = localStorage.getItem("lastConnectedModel") === model
  if (detail)
    return (
      <>
        <button className="flex items-center gap-2 text-sm text-soft" onClick={() => setDetail(false)}>
          <ArrowLeft size={16} /> Tous les appareils
        </button>
        <div className="rounded-3xl bg-[#eeeeef] p-5 text-center text-[#141416]">
          <img
            src={product?.image ?? photo(model)}
            className="mx-auto mb-4 h-40 max-w-full object-contain"
            alt=""
          />
          <h3 className="title">{devices[model]}</h3>
          <p className="text-sm">
            {product ? product.color + " · " : ""}
            {model}
          </p>
        </div>
        {profile(model).experimental && (
          <p className="text-sm text-soft">
            Profil expérimental · Le port série et les fonctions restent à confirmer sur ce modèle.
          </p>
        )}
        <p className="text-sm leading-relaxed text-soft">
          {device.detected
            ? "Vérifiez que ce modèle correspond à votre appareil Bluetooth déjà autorisé."
            : "Jumelez l’appareil dans les réglages Bluetooth, puis sélectionnez-le dans la fenêtre du navigateur pour autoriser les commandes."}
        </p>
        <button
          disabled={!navigator.serial}
          className="pill w-full bg-ink text-page"
          onClick={modelLink && !known ? device.chooseAnother : device.connect}
        >
          Connecter
        </button>
        {device.detected && (
          <button className="pill w-full" onClick={device.chooseAnother}>
            Choisir un autre appareil
          </button>
        )}
        {!navigator.serial && (
          <p className="text-sm text-soft">Utilisez Chrome sur ordinateur ou Android.</p>
        )}
      </>
    )

  const search = normalize(query)
  const matchingWatches = watchModels.filter((m) =>
    search
      ? [m.name, m.id, m.code, "Montres CMF"].some((s) => normalize(s).includes(search))
      : category === categories[2],
  )
  const watch = matchingWatches.length > 0
  const results = catalogue.flatMap(({ name, models }) => {
    const [primary] = models
    if (!search)
      return category === categories[name.includes("Headphone") ? 1 : name.includes("Speaker") ? 3 : 0]
        ? [primary]
        : []
    const label = normalize(name.startsWith("CMF") ? name : "Nothing " + name)
    const match = models.find(
      (id) => (label + normalize(id)).includes(search) || revisions[id]?.toLowerCase() === search,
    )
    return match ? [match] : []
  })

  return (
    <>
      {status !== "demo" && !watch && (
        <button
          className="row w-full rounded-3xl bg-tile p-4 text-left"
          disabled={!navigator.serial}
          onClick={() => (scanning ? scan.current?.abort() : discover())}
        >
          <span className="grid size-11 shrink-0 place-items-center rounded-full bg-accent text-white">
            {scanning ? <LoaderCircle className="animate-spin" /> : <BluetoothSearching size={22} />}
          </span>
          <span className="flex-1">
            <span className="block font-medium">
              {scanning ? "Recherche en cours…" : "Détecter par Bluetooth"}
            </span>
            <span className="mt-1 block text-xs text-soft">
              {scanning
                ? "Annuler la recherche"
                : navigator.serial
                  ? "Identifier le modèle et la couleur via Fast Pair"
                  : "Ouvrez cette page dans Chrome"}
            </span>
          </span>
          <ChevronRight className="shrink-0 text-soft" size={18} />
        </button>
      )}
      {error && (
        <p role="alert" className="text-sm text-soft">
          {error}
        </p>
      )}
      {!watch && device.detected && !known && (
        <p className="text-sm text-soft">
          Appareil autorisé. Lancez la détection ou recherchez son modèle ci-dessous.
        </p>
      )}
      {!watch && device.detected && known && (
        <button
          disabled={scanning}
          onClick={() => setDetail(true)}
          className="row w-full rounded-3xl border border-soft/30 p-3 text-left"
        >
          <img className="size-14 object-contain" src={product?.image ?? photo(model)} alt="" />
          <span className="flex-1">
            {devices[model]}
            <span className="block text-xs text-soft">Appareil autorisé · Vérifier le modèle</span>
          </span>
          <ChevronRight size={18} />
        </button>
      )}
      <fieldset disabled={scanning} className="min-w-0 space-y-4">
        <label className="flex items-center gap-3 rounded-full bg-page px-4 py-3 text-soft focus-within:ring-2 focus-within:ring-accent">
          <Search size={18} />
          <input
            type="search"
            aria-label="Rechercher un modèle"
            className="min-w-0 flex-1 bg-transparent text-sm text-ink outline-none!"
            placeholder="Rechercher un modèle"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        {!search && (
          <div className="grid grid-cols-2 gap-1 sm:flex sm:justify-between">
            {categories.map((name, i) => (
              <button
                key={name}
                onClick={() => setCategory(name)}
                aria-pressed={category === name}
                className="flex min-h-10 flex-1 items-center justify-center gap-1 rounded-full px-1 text-xs text-soft aria-pressed:bg-ink aria-pressed:text-page sm:text-sm"
              >
                {i === 2 && <WatchIcon className="max-sm:hidden" size={16} />}
                {name}
              </button>
            ))}
          </div>
        )}
        {watch && <Watch models={matchingWatches} add={addWatch} />}
        {results.length ? (
          <div className="grid max-h-[min(42dvh,332px)] grid-cols-2 gap-2 overflow-y-auto overscroll-contain sm:grid-cols-3">
            {results.map((id) => (
              <button
                key={id}
                onClick={() => {
                  device.select(id)
                  setDetail(true)
                }}
                className="group flex min-w-0 flex-col items-center rounded-3xl bg-tile px-2 py-3 text-center hover:brightness-110 focus-visible:-outline-offset-2"
              >
                <img
                  src={thumbnail(id)}
                  className="h-20 w-24 max-w-full object-contain drop-shadow-md motion-safe:transition-transform group-hover:scale-105"
                  alt=""
                />
                <span className="flex h-10 items-center text-balance text-sm font-medium leading-tight">
                  {devices[id]}
                </span>
                <span className="font-mono text-[11px] text-soft">
                  {revisions[id]?.toLowerCase() === search ? revisions[id] : id}
                </span>
              </button>
            ))}
          </div>
        ) : (
          !watch && <p className="py-4 text-center text-sm text-soft">Aucun modèle trouvé.</p>
        )}
      </fieldset>
    </>
  )
}
