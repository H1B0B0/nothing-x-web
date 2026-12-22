import { useEffect, useState } from "react"
import { createPortal } from "react-dom"
import { AudioLines, Mic, MicOff, PictureInPicture2, Square } from "lucide-react"
import { canFloat, floatingWindow } from "../ui/floating"
import { Matrix } from "../ui/Matrix"
import type { Talk } from "./useTalk"

type Meter = Talk["meter"]

export function Wave({ level }: { level: number }) {
  return (
    <span
      className={"inline-flex h-7 items-center gap-[3px] " + (level ? "text-emerald-400" : "text-soft")}
      aria-hidden
    >
      {[7, 12, 21, 14, 28, 19, 10, 23, 12, 17, 7].map((h, i) => (
        <span
          key={i}
          className="w-[3px] rounded-full bg-current transition-[height] duration-100"
          style={{ height: 3 + Math.round(((h - 3) * level) / 7) }}
        />
      ))}
    </span>
  )
}
export function MeterButton({ meter, compact = false }: { meter: Meter; compact?: boolean }) {
  const { level, waiting, start, stop } = meter
  const running = level !== null || waiting
  return (
    <button
      type="button"
      aria-label={running ? "Arrêter le voyant micro" : "Activer le voyant micro"}
      aria-pressed={running}
      onClick={running ? stop : start}
      className="inline-flex min-h-10 items-center justify-center gap-2 rounded-full bg-tile px-3 text-xs font-medium text-ink"
    >
      {level !== null && compact ? null : level === null ? (
        <AudioLines size={16} />
      ) : level ? (
        <Mic className="text-emerald-500" size={16} />
      ) : (
        <MicOff className="text-accent" size={16} />
      )}
      {level === null
        ? waiting
          ? "Annuler"
          : "Voyant micro"
        : compact
          ? "Arrêter"
          : level
            ? "Micro actif"
            : "Silence"}
      {level !== null && <Square size={9} fill="currentColor" />}
    </button>
  )
}

export function MicroIndicator({ meter }: { meter: Meter }) {
  const [view, setView] = useState<Window | null>(null)
  const { level, stop } = meter
  useEffect(() => () => view?.close(), [view])
  useEffect(() => {
    if (level === null) view?.close()
  }, [level, view])
  async function toggle() {
    if (view) return view.close()
    try {
      const next = await floatingWindow(290, 86, "Ear (3) · Micro")
      next.addEventListener(
        "pagehide",
        () => {
          setView(null)
          meter.setClock(window)
        },
        { once: true },
      )
      meter.setClock(next)
      setView(next)
    } catch {
      meter.unavailable()
    }
  }
  return (
    <div className="flex items-center gap-2">
      <MeterButton meter={meter} compact />
      {level !== null && canFloat && (
        <button
          className="round size-10 bg-tile text-ink"
          onClick={toggle}
          aria-label="Détacher le voyant"
          title="Détacher le voyant"
          aria-pressed={!!view}
        >
          <PictureInPicture2 size={17} />
        </button>
      )}
      {view &&
        level !== null &&
        createPortal(
          <main className="flex h-dvh items-center justify-center bg-[#0b0b0c] px-3 text-white">
            <div className="flex w-full max-w-90 items-center gap-3">
              <span
                className={
                  "grid size-11 shrink-0 place-items-center rounded-full " +
                  (level ? "bg-emerald-400 text-black" : "bg-accent text-white")
                }
              >
                {level ? <Mic size={22} /> : <MicOff size={22} />}
              </span>
              <div className="min-w-0 flex-1">
                <div className="mb-1 text-[#d2d2d6]">
                  <Matrix text="EAR (3)" height={12} />
                </div>
                <p className="truncate text-base leading-tight font-medium tracking-tight" role="status">
                  {level ? "Micro actif" : "Silence"}
                </p>
              </div>
              <span className="flex max-[255px]:hidden">
                <Wave level={level} />
              </span>
              <button
                type="button"
                className="grid size-8 shrink-0 place-items-center rounded-full bg-white/10 hover:bg-white/20"
                aria-label="Arrêter le voyant micro"
                title="Arrêter le voyant micro"
                onClick={stop}
              >
                <Square size={11} fill="currentColor" />
              </button>
            </div>
          </main>,
          view.document.body,
        )}
    </div>
  )
}

const defaultTitle = document.title
export function AppTitle({ meter }: { meter: Meter }) {
  const { level } = meter
  const text = level === null ? "Nothing X Web" : level ? "Micro actif" : "Silence"
  useEffect(() => {
    document.title = text === "Nothing X Web" ? defaultTitle : text + " · Nothing X Web"
  }, [text])
  return (
    <div className="app-title items-center justify-center gap-2 text-xs font-medium">
      {level === null ? null : level ? (
        <Mic size={15} className="text-emerald-500" />
      ) : (
        <MicOff size={15} className="text-accent" />
      )}
      <span className="truncate">{text}</span>
    </div>
  )
}
