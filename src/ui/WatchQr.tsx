import { useLayoutEffect, useRef, useState } from "react"
import { ArrowUpRight, Camera, ImagePlus } from "lucide-react"
import type { WatchModel } from "../device/watchModels"
import { watchFromQr } from "../device/watchQr"
import { WatchCamera } from "./WatchCamera"
import { scanQr } from "./scanQr"

const colours: Record<string, string> = {
  black: "Noir",
  silver: "Argent",
  orange: "Orange",
  grey: "Gris",
  blue: "Bleu",
  ash: "Gris cendré",
}

type Props = { bluetooth: boolean; choose: (model: WatchModel) => void }

export default function WatchQr({ bluetooth, choose }: Props) {
  const [scanning, setScanning] = useState(false)
  const camera = window.isSecureContext && !!navigator.mediaDevices?.getUserMedia
  const input = useRef<HTMLInputElement>(null)
  const [watch, setWatch] = useState<ReturnType<typeof watchFromQr>>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const panel = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    panel.current?.closest("details")?.scrollIntoView({ block: "start" })
  }, [scanning, watch, error])

  function identify(code: string) {
    setScanning(false)
    const match = watchFromQr(code)
    setWatch(match)
    if (!match)
      setError(
        "Code non reconnu. Utilisez le QR d’association de la montre ou choisissez le modèle dans la liste.",
      )
  }

  async function readPhoto(file: File) {
    setBusy(true)
    setWatch(undefined)
    setError("")
    try {
      identify(await scanQr(file))
    } catch {
      setError("QR illisible. Cadrez le code de près dans une image PNG, JPEG ou WebP de 8 Mo maximum.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <div ref={panel} className="space-y-3 pb-1 pt-2 leading-relaxed">
      {scanning ? (
        <WatchCamera
          onCode={identify}
          onStop={(message = "") => {
            setScanning(false)
            setError(message)
          }}
        />
      ) : watch ? (
        <div className="space-y-3 rounded-2xl bg-page p-3">
          <div className="flex items-center gap-3" role="status">
            <img className="size-20 shrink-0 object-contain" src={watch.image} alt="" />
            <div className="min-w-0">
              <p className="font-medium">{watch.model.name}</p>
              <p className="text-sm text-soft">
                {watch.model.id} · {watch.color ? colours[watch.color] : "Coloris illustratif"}
              </p>
            </div>
          </div>
          {bluetooth && (
            <button className="pill w-full bg-ink text-page" onClick={() => choose(watch.model)}>
              Sélectionner en Bluetooth
            </button>
          )}
          <button className="pill w-full text-soft" onClick={() => setWatch(undefined)}>
            Lire un autre code
          </button>
        </div>
      ) : (
        <>
          <p className="text-soft">
            Scannez le QR affiché au jumelage. Si votre montre est déjà associée, choisissez son modèle
            dans la liste.
          </p>
          {camera && (
            <button
              className="pill flex w-full items-center justify-center gap-2 bg-ink text-page"
              disabled={busy}
              onClick={() => {
                setError("")
                setWatch(undefined)
                setScanning(true)
              }}
            >
              <Camera size={18} aria-hidden /> Scanner avec la caméra
            </button>
          )}
          <input
            type="file"
            hidden
            ref={input}
            aria-label="Photo du QR de la montre"
            accept="image/png,image/jpeg,image/webp"
            onChange={(event) => {
              const file = event.target.files?.[0]
              event.target.value = ""
              if (file) void readPhoto(file)
            }}
          />
          <button
            className="pill flex w-full items-center justify-center gap-2 bg-page"
            disabled={busy}
            onClick={() => input.current?.click()}
          >
            <ImagePlus size={18} aria-hidden />
            {busy ? "Lecture…" : "Choisir une photo"}
          </button>
        </>
      )}
      {error && <p role="alert">{error}</p>}
      <p className="text-xs leading-relaxed text-soft">
        L’image reste sur cet appareil. Le QR identifie le modèle. L’accès aux données privées de la
        montre demande une autorisation distincte.
      </p>
      {!scanning && (
        <a
          className="inline-flex min-h-11 items-center gap-1 font-medium"
          href="https://intl.nothing.tech/pages/nothing-x-app-download"
          target="_blank"
          rel="noopener noreferrer"
        >
          Associer avec Nothing X <ArrowUpRight size={16} aria-hidden />
        </a>
      )}
    </div>
  )
}
