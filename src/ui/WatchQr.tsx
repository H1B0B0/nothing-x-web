import { useRef, useState } from "react"
import { ArrowUpRight, ImagePlus } from "lucide-react"
import type { WatchModel } from "../device/watchModels"
import { watchFromQr } from "../device/watchQr"
import { scanQr } from "./scanQr"

const colours: Record<string, string> = {
  black: "Noir",
  silver: "Argent",
  orange: "Orange",
  grey: "Gris",
  blue: "Bleu",
  ash: "Gris cendré",
}

export default function WatchQr({ choose }: { choose: (model: WatchModel) => void }) {
  const input = useRef<HTMLInputElement>(null)
  const [watch, setWatch] = useState<ReturnType<typeof watchFromQr>>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  async function identify(file: File) {
    setBusy(true)
    setWatch(undefined)
    setError("")
    try {
      const match = watchFromQr(await scanQr(file))
      if (match) setWatch(match)
      else
        setError(
          "Code non reconnu. Utilisez le QR d’association de la montre ou choisissez le modèle dans la liste.",
        )
    } catch {
      setError("QR illisible. Cadrez le code de près dans une image PNG, JPEG ou WebP de 8 Mo maximum.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-3 pb-1 pt-2 leading-relaxed">
      <p className="text-soft">
        Choisissez une photo du code affiché par la montre. L’image reste sur cet appareil. Si la montre
        est déjà associée, choisissez simplement le modèle sans la dissocier.
      </p>
      <input
        type="file"
        hidden
        ref={input}
        aria-label="Photo du QR de la montre"
        accept="image/png,image/jpeg,image/webp"
        onChange={(event) => {
          const file = event.target.files?.[0]
          event.target.value = ""
          if (file) void identify(file)
        }}
      />
      <button
        className="pill flex w-full items-center justify-center gap-2 bg-page"
        disabled={busy}
        onClick={() => input.current?.click()}
      >
        <ImagePlus size={18} aria-hidden />
        {busy ? "Lecture…" : watch ? "Changer de photo" : "Choisir une photo"}
      </button>
      {error && <p role="alert">{error}</p>}
      {watch && (
        <div className="space-y-3 rounded-2xl bg-page p-3">
          <div className="flex items-center gap-3" role="status">
            <img className="size-16 shrink-0 object-contain" src={watch.image} alt="" />
            <div className="min-w-0">
              <p className="font-medium">{watch.model.name}</p>
              <p className="text-xs text-soft">
                {watch.model.id} · {watch.color ? colours[watch.color] : "Coloris illustratif"}
              </p>
            </div>
          </div>
          <button className="pill w-full bg-ink text-page" onClick={() => choose(watch.model)}>
            Sélectionner en Bluetooth
          </button>
        </div>
      )}
      <p className="text-xs leading-relaxed text-soft">
        Le QR identifie le modèle. Pour la première association, scannez-le dans Nothing X sur votre
        téléphone et confirmez sur la montre. Cette autorisation reste dans l’application officielle.
      </p>
      <a
        className="inline-flex min-h-11 items-center gap-1 font-medium"
        href="https://intl.nothing.tech/pages/nothing-x-app-download"
        target="_blank"
        rel="noopener noreferrer"
      >
        Télécharger Nothing X <ArrowUpRight size={16} aria-hidden />
      </a>
    </div>
  )
}
