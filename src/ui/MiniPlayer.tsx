import { useEffect, useImperativeHandle, useRef, useState, type Ref } from "react"
import { createPortal } from "react-dom"
import { AudioLines, ChevronDown, PictureInPicture2, Radio, RefreshCw } from "lucide-react"
import type { Device } from "../device/useDevice"
import { devices, batteryLabels } from "../device/models"
import { useCall } from "../call/useCall"
import { CallControls, CallPrompt, callLabel } from "../call/CallControls"
import { Modal } from "./Controls"
import { NoiseModes } from "./Sound"

type FloatingApi = { requestWindow: (options: { width: number; height: number }) => Promise<Window> }
const pip = (window as Window & { documentPictureInPicture?: FloatingApi }).documentPictureInPicture
const canFloat = Boolean(pip && window.top === window)

async function floatingWindow(width: number, height: number) {
  const view = await pip!.requestWindow({ width, height })
  view.document.title = "Nothing X Web"
  view.document.documentElement.lang = "fr"
  view.document.documentElement.classList.toggle(
    "light",
    document.documentElement.classList.contains("light"),
  )
  document
    .querySelectorAll('style, link[rel="stylesheet"]')
    .forEach((node) => view.document.head.append(node.cloneNode(true)))
  return view
}

function QuickControls({ device: d }: { device: Device }) {
  const battery = d.state.battery
  return (
    <>
      <div className="row">
        <strong className="font-medium">{devices[d.model]}</strong>
        {d.status === "live" ? (
          <button
            className="flex items-center gap-2 bg-transparent text-sm text-soft"
            aria-label="Actualiser"
            onClick={d.refresh}
          >
            Connecté <RefreshCw size={15} />
          </button>
        ) : (
          <span className="text-sm text-soft">Démo</span>
        )}
      </div>
      <dl className="flex justify-around rounded-3xl bg-panel px-2 py-3 text-center text-sm tabular-nums">
        {d.profile.batteryIds.map((id) => (
          <div key={id}>
            <dt className="text-xs text-soft">{batteryLabels[id]}</dt>
            <dd>{battery?.[id] ? battery[id].percent + "%" : "—"}</dd>
          </div>
        ))}
      </dl>
      {d.profile.anc && <NoiseModes device={d} />}
    </>
  )
}

type Props = {
  floatMenu: Ref<() => void>
  device: Device
  light: boolean
  quick: boolean
  open: () => void
  close: () => void
}

export function MiniPlayer({ device: d, light, quick, open, close, floatMenu }: Props) {
  const [view, setView] = useState<Window | null>(null)
  const [compact, setCompact] = useState(false)
  const mounted = useRef(true)
  const call = useCall(d)
  const tracking = call.phase === "live" || call.phase === "starting"
  const label = callLabel(call)
  useEffect(
    () => () => {
      mounted.current = false
    },
    [],
  )
  useEffect(() => () => view?.close(), [view])
  useEffect(() => {
    view?.document.documentElement.classList.toggle("light", light)
  }, [view, light])
  useEffect(() => {
    if (!tracking) return
    const previous = document.title
    document.title = label + " · Ear (3) · Nothing X Web"
    return () => {
      document.title = previous
    }
  }, [tracking, label])

  async function float(small = false) {
    if (!canFloat) return open()
    if (view) {
      view.focus()
      return
    }
    try {
      const next = await floatingWindow(
        small ? 330 : 370,
        small ? 196 : call.supported ? 456 : d.profile.anc ? 260 : 135,
      )
      setCompact(small)
      if (!mounted.current) return next.close()
      next.addEventListener(
        "pagehide",
        () => {
          setView(null)
          call.stop()
        },
        { once: true },
      )
      setView(next)
      if (quick) close()
    } catch {
      if (mounted.current) open()
    }
  }
  useImperativeHandle(floatMenu, () => () => {
    if (canFloat) void float()
  })
  function begin() {
    if (!view) void float(true)
    call.start()
  }
  const controls = (
    <>
      <QuickControls device={d} />
      {call.supported && (
        <CallControls call={call} start={begin} walkie={!!(d.state.mic && d.state.walkie)} />
      )}
    </>
  )
  return (
    <>
      <div className="app-title items-center justify-center text-xs text-soft">
        <button
          style={{ WebkitAppRegion: "no-drag" } as React.CSSProperties}
          className="flex max-w-full items-center gap-2 rounded-full bg-panel px-3 py-1 hover:text-ink"
          onClick={open}
          aria-label="Menu rapide"
        >
          {tracking ? (
            <AudioLines size={14} className="text-accent" />
          ) : (
            <span className="size-1.5 rounded-full bg-accent" />
          )}
          <span className="truncate">
            {devices[d.model]} · {tracking ? label : "Menu rapide"}
          </span>
          <ChevronDown size={14} />
        </button>
      </div>
      {call.supported && (
        <button
          title="Mode appel · Activer le talkie-walkie et suivre le micro localement"
          aria-label="Mode appel · talkie-walkie et suivi micro"
          disabled={!call.ready || call.pending}
          onClick={tracking || call.restore ? open : begin}
          className="round max-[530px]:hidden min-[760px]:w-auto min-[760px]:gap-2 min-[760px]:px-4"
        >
          <Radio size={18} className={tracking ? "text-accent" : ""} />
          <span className="text-sm max-[760px]:hidden">
            {call.restore && !tracking ? "Retour d’appel" : tracking ? label : "Appel · suivi micro"}
          </span>
        </button>
      )}
      <button
        className="round max-[480px]:hidden"
        title="Menu rapide · Mini-fenêtre"
        aria-label="Mini-fenêtre"
        aria-pressed={!!view}
        onClick={() => (view ? view.close() : float())}
      >
        <PictureInPicture2 size={20} />
      </button>
      {call.suggestion.offer && !quick && !view && (
        <div className="fixed bottom-5 right-4 z-30 w-[min(360px,calc(100vw-2rem))]">
          <CallPrompt call={call} start={begin} />
        </div>
      )}
      {quick && (
        <Modal
          title="Menu rapide"
          close={() => {
            if (!view) call.stop()
            close()
          }}
        >
          {controls}
          {canFloat && (
            <button
              className="pill w-full"
              onClick={() => {
                if (view) close()
                void float()
              }}
            >
              {view ? "Voir la mini-fenêtre" : "Afficher au-dessus des fenêtres"}
            </button>
          )}
        </Modal>
      )}
      {view &&
        createPortal(
          compact ? (
            <main className="p-2">
              <CallControls
                call={call}
                start={begin}
                walkie={!!(d.state.mic && d.state.walkie)}
                expand={() => {
                  view.resizeTo(370, 456 + Math.max(0, view.outerHeight - view.innerHeight))
                  setCompact(false)
                }}
              />
            </main>
          ) : (
            <main className="space-y-4 p-4">{controls}</main>
          ),
          view.document.body,
        )}
    </>
  )
}
