import { scanQr } from "./scanQr"
import { Explore } from "./Explore"
import { useRef, useState } from "react"
import { Check, Download, ImagePlus, Pencil, QrCode, Share2, Trash2, X } from "lucide-react"
import { eqNames, exportProfile, importProfile } from "../device/eqProfile"
import { readLibrary, saveLibrary, type Profile } from "../device/eqStorage"
import type { Model } from "../device/models"
import type { Band } from "../device/bands"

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
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"))
  if (!blob) throw Error()
  return new File([blob], "nothing-x-eq.png", { type: blob.type })
}

function download(file: File) {
  const link = document.createElement("a")
  link.href = URL.createObjectURL(file)
  link.download = file.name
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 30000)
}

function canShare(file: File) {
  try {
    return typeof navigator.share === "function" && navigator.canShare?.({ files: [file] })
  } catch {
    return false
  }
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
  const [library, setLibrary] = useState(() => readLibrary(model))
  const saved = library.profiles
  const readOnly = library.raw === undefined
  const [editing, setEditing] = useState<{ profile: Profile; value: string }>()
  const [title, setTitle] = useState("")
  const [note, setNote] = useState("")
  const [busy, setBusy] = useState(false)
  const [shown, setShown] = useState<{ fingerprint: string; file: File; shareable: boolean }>()
  const canvas = useRef<HTMLCanvasElement>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const fingerprint = JSON.stringify([model, title, values, precision])
  const name = title.trim()
  const exists = saved.some((p) => p.name === name)
  if (!eqNames[model]) return null
  const replacement = editing?.value.trim() ?? ""
  const renameError = !replacement
    ? "Saisissez un nom."
    : replacement.length > 16
      ? "16 caractères maximum."
      : saved.some((p) => p !== editing?.profile && p.name === replacement)
        ? "Ce nom existe déjà."
        : ""
  async function store(next: Profile[], renamed?: Profile) {
    if (next.length > 20) {
      setNote("20 profils maximum. Supprimez un profil pour en ajouter un.")
      return
    }
    setBusy(true)
    setEditing(undefined)
    try {
      const updated = await saveLibrary(library, next)
      if (!updated) {
        setLibrary(readLibrary(model))
        setNote("Les profils ont changé. Vérifiez la liste actualisée avant de réessayer.")
        return
      }
      setLibrary(updated)
      if (renamed) {
        if (name === renamed.name) setTitle(replacement)
        setNote("Profil renommé.")
      } else
        setNote(next.length < saved.length ? "Profil supprimé." : "Profil enregistré sur cet appareil.")
    } catch {
      setNote("Enregistrement local impossible. Vérifiez le nom et le stockage du navigateur.")
    } finally {
      setBusy(false)
    }
  }
  function rename(p: Profile) {
    if (renameError || p.name === replacement) return
    void store(
      saved.map((other) => (other === p ? { ...p, name: replacement } : other)),
      p,
    )
  }
  function select(p: Profile, legacy = false) {
    setEditing(undefined)
    setTitle(p.name)
    preview(p.bands, p.precision)
    setShown(undefined)
    setNote(
      (legacy ? "Modèle non précisé dans le QR. " : "") +
        (localOnly
          ? "Aperçu chargé. Aucun envoi à l’appareil."
          : "Aperçu chargé. Vérifiez les bandes puis choisissez « Appliquer »."),
    )
  }
  async function createQr() {
    setShown(undefined)
    setBusy(true)
    setNote("")
    try {
      const value = await exportProfile(name, values, model, precision)
      if (!canvas.current) return
      const file = await paint(canvas.current, value)
      setShown({ fingerprint, file, shareable: canShare(file) })
    } catch {
      setNote("Création du QR impossible. Vérifiez le nom et les bandes.")
    } finally {
      setBusy(false)
    }
  }
  async function share(file: File) {
    setBusy(true)
    setNote("")
    try {
      await navigator.share({ files: [file] })
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError"))
        setNote("Partage indisponible. Téléchargez le PNG pour le partager.")
    } finally {
      setBusy(false)
    }
  }
  async function read(file: File) {
    setShown(undefined)
    setBusy(true)
    setNote("")
    try {
      const data = await scanQr(file)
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
            Lecture locale. Le QR contient le nom du profil, le modèle et les bandes.
          </p>
          {readOnly && (
            <p role="status" className="text-xs text-soft">
              Stockage indisponible ou incomplet. Les profils lisibles restent exportables en QR.
            </p>
          )}
          {saved.map((p) =>
            editing?.profile === p ? (
              <div key={p.name}>
                <div className="row gap-1">
                  <input
                    autoFocus
                    aria-label="Nouveau nom"
                    className="min-w-0 flex-1 rounded-xl bg-tile px-3 py-3"
                    value={editing.value}
                    onFocus={(event) => event.target.select()}
                    onChange={(event) => setEditing({ profile: p, value: event.target.value })}
                    onKeyDown={(event) => {
                      if (event.nativeEvent.isComposing) return
                      if (event.key === "Enter") rename(p)
                      if (event.key === "Escape") {
                        event.preventDefault()
                        setEditing(undefined)
                      }
                    }}
                  />
                  <button
                    className="round shrink-0 bg-ink text-page disabled:opacity-40"
                    aria-label="Valider le nom"
                    disabled={!!renameError || p.name === replacement}
                    onClick={() => rename(p)}
                  >
                    <Check size={17} />
                  </button>
                  <button
                    className="round shrink-0"
                    aria-label="Annuler le renommage"
                    onClick={() => setEditing(undefined)}
                  >
                    <X size={17} />
                  </button>
                </div>
                {renameError && (
                  <p role="status" className="mt-1 text-xs text-soft">
                    {renameError}
                  </p>
                )}
              </div>
            ) : (
              <div key={p.name} className="row gap-1">
                <button
                  className="min-w-0 flex-1 truncate rounded-xl bg-tile px-3 py-2 text-left"
                  onClick={() => select(p)}
                >
                  {p.name}
                </button>
                <button
                  className="round shrink-0 disabled:opacity-40"
                  disabled={readOnly}
                  aria-label={"Renommer " + p.name}
                  onClick={() => {
                    setEditing({ profile: p, value: p.name })
                    setNote("")
                  }}
                >
                  <Pencil size={16} />
                </button>
                <button
                  className="round shrink-0 disabled:opacity-40"
                  disabled={readOnly}
                  aria-label={"Supprimer " + p.name}
                  onClick={() => {
                    if (window.confirm("Supprimer ce profil local ?"))
                      store(saved.filter((other) => other !== p))
                  }}
                >
                  <Trash2 size={16} />
                </button>
              </div>
            ),
          )}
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
            className="pill w-full bg-ink text-page disabled:opacity-45"
            disabled={readOnly || !name || !values.length}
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
              onClick={createQr}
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
          <div className="space-y-2" hidden={shown?.fingerprint !== fingerprint}>
            <canvas
              ref={canvas}
              aria-label="QR du profil"
              className="mx-auto w-full max-w-64 rounded-xl"
            />
            {shown?.fingerprint === fingerprint && (
              <>
                {shown.shareable && (
                  <button
                    className="pill flex w-full items-center justify-center gap-2 bg-ink text-page"
                    onClick={() => share(shown.file)}
                  >
                    <Share2 size={16} />
                    Partager le QR
                  </button>
                )}
                <button
                  className="mx-auto flex min-h-11 items-center gap-2"
                  onClick={() => download(shown.file)}
                >
                  <Download size={16} />
                  Télécharger le PNG
                </button>
              </>
            )}
          </div>
          <p className="text-xs text-soft" role="status">
            {busy ? "Traitement…" : note}
          </p>
        </fieldset>
      </details>
    </>
  )
}
