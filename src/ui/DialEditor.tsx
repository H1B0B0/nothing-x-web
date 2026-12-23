import { useEffect, useRef, useState } from "react"
import { Download, ImagePlus, RotateCcw } from "lucide-react"
import { dialSizes, photoDial } from "../device/dial"
import { watchModels, type WatchModel } from "../device/watchModels"
import { Select } from "./Controls"

function download(file: Blob, name: string) {
  const link = document.createElement("a")
  link.href = URL.createObjectURL(file)
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 30000)
}

type View = { zoom: number; x: number; y: number; shade: number }
const initial: View = { zoom: 100, x: 50, y: 50, shade: 0 }

function draw(canvas: HTMLCanvasElement, image: ImageBitmap | undefined, v: View) {
  const ctx = canvas.getContext("2d")!
  const { width: w, height: h } = canvas
  ctx.fillStyle = "#101012"
  ctx.fillRect(0, 0, w, h)
  if (image) {
    const scale = (Math.max(w / image.width, h / image.height) * v.zoom) / 100
    const width = image.width * scale,
      height = image.height * scale
    ctx.imageSmoothingQuality = "high"
    ctx.drawImage(image, ((w - width) * v.x) / 100, ((h - height) * v.y) / 100, width, height)
  } else {
    // A built-in dial to try the editor without picking a photo.
    ctx.save()
    ctx.translate(w / 2, h / 2)
    ctx.scale(w / 466, w / 466)
    for (let i = 0; i < 60; i++) {
      ctx.fillStyle = i % 5 === 0 ? "#f6f5f2" : "#68686a"
      ctx.fillRect(-1.5, -214, 3, i % 5 === 0 ? 18 : 6)
      ctx.rotate(Math.PI / 30)
    }
    for (let x = -144; x <= 144; x += 12)
      for (let y = -144; y <= 144; y += 12) {
        const d = Math.hypot(x, y)
        if (d > 160) continue
        ctx.fillStyle = d < 94 ? "#fa392f" : "#3f4044"
        ctx.beginPath()
        ctx.arc(x, y, d < 94 ? 4.7 : 2.1, 0, Math.PI * 2)
        ctx.fill()
      }
    ctx.restore()
  }
  ctx.fillStyle = "rgba(0,0,0," + v.shade / 100 + ")"
  ctx.fillRect(0, 0, w, h)
}

export default function DialEditor({
  model,
  install,
}: {
  model?: WatchModel
  install?: (full: ImageData, thumb: ImageData, style: number) => void
}) {
  const [style, setStyle] = useState(0)
  const [selected, select] = useState<WatchModel>(model ?? watchModels[0])
  const [view, setView] = useState(initial)
  const [image, setImage] = useState<ImageBitmap>()
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  const [clock, setClock] = useState(true)
  const canvas = useRef<HTMLCanvasElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const generation = useRef(0)
  const { width, height, thumbWidth, thumbHeight } = dialSizes[selected.id]
  useEffect(
    () => () => {
      generation.current++
    },
    [],
  )
  useEffect(() => () => image?.close(), [image])
  useEffect(() => {
    draw(canvas.current!, image, view)
  }, [image, view, width, height])
  async function load(file: File) {
    const token = ++generation.current
    setError("")
    setBusy(true)
    try {
      if (file.size > 10 * 1024 * 1024 || !["image/png", "image/jpeg", "image/webp"].includes(file.type))
        throw Error()
      const photo = await createImageBitmap(file)
      if (token !== generation.current) {
        photo.close()
        return
      }
      if (photo.width * photo.height > 32_000_000) {
        photo.close()
        throw Error()
      }
      setView(initial)
      setImage(photo)
    } catch {
      if (token === generation.current)
        setError("Image illisible. Choisissez un PNG, JPEG ou WebP de 10 Mo et 32 Mpx maximum.")
    } finally {
      if (token === generation.current) setBusy(false)
    }
  }
  function save(binary: boolean, transfer = false) {
    const full = canvas.current!
    const name = selected.id + "-fond"
    if (!binary) {
      full.toBlob(
        (blob) => (blob ? download(blob, name + ".png") : setError("Export indisponible.")),
        "image/png",
      )
      return
    }
    const thumb = document.createElement("canvas")
    thumb.width = thumbWidth
    thumb.height = thumbHeight
    draw(thumb, image, view)
    const pixels = (c: HTMLCanvasElement) => c.getContext("2d")!.getImageData(0, 0, c.width, c.height)
    if (transfer && install) {
      install(pixels(full), pixels(thumb), style)
      return
    }
    download(new Blob([photoDial(selected.id, pixels(full), pixels(thumb))]), name + ".bin")
  }
  function slider(label: string, key: keyof View, min: number, max: number) {
    return (
      <label className="block text-xs">
        <span className="row mb-2">
          {label}
          <span className="font-mono text-soft">{view[key]} %</span>
        </span>
        <input
          className="w-full accent-accent"
          type="range"
          min={min}
          max={max}
          value={view[key]}
          aria-label={label}
          onChange={(e) => setView({ ...view, [key]: Number(e.target.value) })}
        />
      </label>
    )
  }
  return (
    <section className="mt-4 grid min-w-0 gap-4 text-sm">
      {!model && (
        <Select
          aria-label="Format de la montre"
          value={selected.id}
          onChange={(e) => select(watchModels.find((m) => m.id === e.target.value)!)}
        >
          {watchModels.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </Select>
      )}
      <div className="grid justify-items-center gap-3">
        <div
          className={
            "relative w-[min(100%,228px)] overflow-hidden bg-black ring-4 ring-black/25 " +
            (width === height ? "rounded-full" : "rounded-[22%]")
          }
        >
          <canvas
            aria-label="Aperçu du fond"
            ref={canvas}
            width={width}
            height={height}
            className="block h-auto w-full"
          />
          {clock && (
            <span
              aria-hidden
              className="absolute inset-0 grid place-items-center font-mono text-[clamp(28px,10vw,40px)] font-medium tracking-tighter text-white drop-shadow-lg"
            >
              10:09
            </span>
          )}
        </div>
        <label className="flex items-center gap-2 text-xs text-soft">
          <input
            type="checkbox"
            className="accent-accent"
            checked={clock}
            onChange={(e) => setClock(e.target.checked)}
          />{" "}
          Simuler l’heure · {width} × {height}
        </label>
      </div>
      <div className="flex gap-2">
        <input
          type="file"
          ref={input}
          hidden
          aria-label="Image du cadran"
          accept="image/png,image/jpeg,image/webp"
          onChange={(e) => {
            const file = e.target.files?.[0]
            e.target.value = ""
            if (file) void load(file)
          }}
        />
        <button
          disabled={busy}
          className="pill flex flex-1 items-center justify-center gap-2 bg-ink text-page"
          onClick={() => input.current?.click()}
        >
          <ImagePlus size={16} /> {image ? "Changer la photo" : "Choisir une photo"}
        </button>
        <button
          className="round shrink-0 bg-page"
          aria-label="Réinitialiser le cadran"
          onClick={() => {
            generation.current++
            setBusy(false)
            setView(initial)
            setImage(undefined)
            setError("")
            setClock(true)
          }}
        >
          <RotateCcw size={16} />
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      {image && (
        <>
          {slider("Zoom", "zoom", 100, 300)}
          {slider("Horizontal", "x", 0, 100)}
          {slider("Vertical", "y", 0, 100)}
        </>
      )}
      {slider("Assombrir", "shade", 0, 80)}
      <div className="flex flex-wrap gap-2">
        <button
          disabled={busy}
          className="pill flex flex-1 items-center justify-center gap-1 bg-page"
          onClick={() => save(false)}
        >
          <Download size={15} /> PNG
        </button>
        {selected.id === "D398" && (
          <button
            disabled={busy}
            className="pill flex flex-1 items-center justify-center gap-1 bg-page"
            onClick={() => save(true)}
          >
            <Download size={15} /> BIN
          </button>
        )}
      </div>
      <p className="text-xs leading-relaxed text-soft">
        {install
          ? "Une copie du fond sera enregistrée sur la montre. L’heure sera dessinée par la montre, son emplacement peut différer de l’aperçu."
          : "Seul le fond est exporté. La photo reste sur cet appareil. Aucun envoi vers la montre."}
        {selected.id === "D398" && " Le format BIN est expérimental et réservé à la Watch Pro 2."}
      </p>
      {install && (
        <>
          <Select
            aria-label="Style de l’heure"
            value={style}
            onChange={(e) => setStyle(Number(e.target.value))}
          >
            {[0, 1, 2, 3, 4].map((n) => (
              <option key={n} value={n}>
                Horloge · style {n + 1}
              </option>
            ))}
          </Select>
          <button className="pill bg-ink text-page" disabled={busy} onClick={() => save(true, true)}>
            Ajouter ce cadran
          </button>
        </>
      )}
    </section>
  )
}
