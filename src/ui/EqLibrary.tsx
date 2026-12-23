import { Explore } from "./Explore"
import { useRef, useState } from "react"
import { Download, ImagePlus, QrCode, Trash2 } from "lucide-react"
import { eqNames, exportProfile, importProfile, parseProfile, profileBytes } from "../device/eqProfile"
import type { Model } from "../device/models"
import type { Band } from "../device/bands"

type Profile = { name: string; bands: Band[]; precision?: Band[] }
function load(model: Model) {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem("eq:" + model) ?? "[]")
    if (Array.isArray(saved))
      return saved.slice(0, 20).flatMap((data: unknown) => {
        try {
          if (typeof data !== "string" || data.length > 1024) return []
          const { name, bands, precision } = parseProfile(
            Uint8Array.from(atob(data), (v) => v.charCodeAt(0)),
            model,
          )
          return [{ name, bands, precision }]
        } catch {
          return []
        }
      })
  } catch {
    /* Local storage may be disabled. */
  }
  return []
}

async function scan(file: File) {
  if (file.size > 8 * 1024 * 1024 || !["image/png", "image/jpeg", "image/webp"].includes(file.type))
    throw Error("Choisissez une image PNG, JPEG ou WebP de 8 Mo maximum.")
  const bitmap = await createImageBitmap(file)
  try {
    const canvas = document.createElement("canvas")
    const scale = Math.min(1, 1800 / Math.max(bitmap.width, bitmap.height))
    canvas.width = Math.round(bitmap.width * scale)
    canvas.height = Math.round(bitmap.height * scale)
    const context = canvas.getContext("2d")!
    context.fillStyle = "white"
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    const { decodeQR } = await import("qr/decode.js")
    return decodeQR(context.getImageData(0, 0, canvas.width, canvas.height), { format: "RGBA" })
  } finally {
    bitmap.close()
  }
}

async function paint(canvas: HTMLCanvasElement, value: string) {
  const { encodeQR } = await import("qr")
  const grid = encodeQR(value, "raw", { ecc: "medium", border: 4 })
  const size = 8
  canvas.width = canvas.height = grid.length * size
  const ctx = canvas.getContext("2d")!
  ctx.fillStyle = "white"
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.fillStyle = "black"
  grid.forEach((row, y) =>
    row.forEach((on, x) => {
      if (on) ctx.fillRect(x * size, y * size, size, size)
    }),
  )
}
function download(canvas: HTMLCanvasElement) {
  canvas.toBlob((blob) => {
    if (!blob) return
    const link = document.createElement("a")
    link.href = URL.createObjectURL(blob)
    link.download = "nothing-x-eq.png"
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 30000)
  }, "image/png")
}

export function EqLibrary({
  model,
  values,
  precision,
  preview,
  localOnly = false,
}: {
  model: Model
  values: Band[]
  precision?: Band[]
  preview: (bands: Band[], precision?: Band[]) => void
  localOnly?: boolean
}) {
  const [saved, setSaved] = useState<Profile[]>(() => load(model))
  const [title, setTitle] = useState("")
  const [note, setNote] = useState("")
  const [busy, setBusy] = useState(false)
  const [shown, setShown] = useState("")
  const canvas = useRef<HTMLCanvasElement>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const fingerprint = JSON.stringify([title, values, precision])
  const name = title.trim()
  const exists = saved.some((p) => p.name === name)
  if (!eqNames[model]) return null
  function store(next: Profile[]) {
    try {
      if (next.length > 20) {
        setNote("20 profils maximum. Supprimez un profil pour en ajouter un.")
        return
      }
      localStorage.setItem(
        "eq:" + model,
        JSON.stringify(
          next.map((p) =>
            btoa(String.fromCharCode(...profileBytes(p.name, p.bands, model, p.precision))),
          ),
        ),
      )
      setSaved(next)
      setNote(next.length < saved.length ? "Profil supprimé." : "Profil enregistré sur cet appareil.")
    } catch {
      setNote("Enregistrement local impossible. Vérifiez le nom et le stockage du navigateur.")
    }
  }
  function select(p: Profile, legacy = false) {
    setTitle(p.name)
    preview(p.bands, p.precision)
    setShown("")
    setNote(
      (legacy ? "Modèle non précisé dans le QR. " : "") +
        (localOnly
          ? "Aperçu chargé. Aucun envoi à l’appareil."
          : "Aperçu chargé. Vérifiez les bandes puis choisissez « Appliquer »."),
    )
  }
  async function share() {
    setShown("")
    setBusy(true)
    setNote("")
    try {
      const value = await exportProfile(name, values, model, precision)
      if (canvas.current) await paint(canvas.current, value)
      setShown(fingerprint)
    } catch {
      setNote("Création du QR impossible. Vérifiez le nom et les bandes.")
    } finally {
      setBusy(false)
    }
  }
  async function read(file: File) {
    setShown("")
    setBusy(true)
    setNote("")
    try {
      const data = await scan(file)
      const profile = await importProfile(data, model)
      select(profile, !profile.device)
    } catch (error) {
      const reason = error instanceof Error ? error.message : ""
      setNote(
        /^(Ce profil|Les bandes|Choisissez une image)/.test(reason)
          ? reason
          : "QR EQ illisible ou incompatible. Essayez une image cadrée sur le code.",
      )
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      {!!values.length && <Explore values={values} onChoose={(p) => select({ ...p, precision })} />}
      <details className="rounded-2xl bg-page p-4 text-sm">
        <summary className="cursor-pointer font-medium">Mes profils et QR codes</summary>
        <fieldset className="mt-4 min-w-0 space-y-3" disabled={busy}>
          <p className="text-xs text-soft">
            {model === "B192"
              ? "Import et export des courbes principale et de précision compatibles. Lecture seule sur le casque."
              : "Profils à huit bandes pour " + eqNames[model] + "."}{" "}
            Lecture locale, sans caméra ni envoi de fichier.
          </p>
          {saved.map((p) => (
            <div key={p.name} className="row gap-2">
              <button
                className="min-w-0 flex-1 truncate rounded-xl bg-tile px-3 py-2 text-left"
                onClick={() => select(p)}
              >
                {p.name}
              </button>
              <button
                className="round shrink-0"
                aria-label={"Supprimer " + p.name}
                onClick={() => {
                  if (window.confirm("Supprimer ce profil local ?"))
                    store(saved.filter((other) => other !== p))
                }}
              >
                <Trash2 size={16} />
              </button>
            </div>
          ))}
          <input
            className="w-full rounded-xl bg-tile px-3 py-3"
            aria-label="Nom du profil"
            placeholder="Nom du profil"
            value={title}
            maxLength={48}
            onChange={(event) => {
              setTitle(event.target.value)
              setNote("")
            }}
          />
          <button
            className="pill w-full bg-ink text-page"
            disabled={!name || !values.length}
            onClick={() => {
              if (!exists || window.confirm("Remplacer le profil du même nom ?"))
                store([{ name, bands: values, precision }, ...saved.filter((p) => p.name !== name)])
            }}
          >
            {exists ? "Remplacer" : "Enregistrer"}
          </button>
          <div className="flex flex-wrap gap-2">
            <button
              className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-full bg-tile px-3 disabled:opacity-45"
              disabled={!name || !values.length}
              onClick={share}
            >
              <QrCode size={16} />
              Créer le QR
            </button>
            <button
              className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-full bg-tile px-3"
              onClick={() => fileInput.current?.click()}
            >
              <ImagePlus size={16} />
              Importer
            </button>
          </div>
          <input
            hidden
            ref={fileInput}
            aria-label="Importer une image QR"
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={(e) => {
              const file = e.target.files?.[0]
              e.target.value = ""
              if (file) void read(file)
            }}
          />
          <div className="space-y-2" hidden={shown !== fingerprint}>
            <canvas
              ref={canvas}
              aria-label="QR du profil"
              className="mx-auto w-full max-w-64 rounded-xl"
            />
            <button
              className="mx-auto flex items-center gap-2 py-2"
              onClick={() => download(canvas.current!)}
            >
              <Download size={16} />
              Télécharger le PNG
            </button>
          </div>
          <p className="text-xs text-soft" role="status">
            {busy ? "Traitement…" : note}
          </p>
        </fieldset>
      </details>
    </>
  )
}
