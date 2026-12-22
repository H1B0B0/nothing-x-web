import { useEffect, useState } from "react"
import { createPortal } from "react-dom"
import { PictureInPicture2 } from "lucide-react"
import type { Device } from "../device/useDevice"
import { devices, batteryLabels } from "../device/models"
import { NoiseModes } from "./Sound"

type FloatingApi = { requestWindow: (options: { width: number; height: number }) => Promise<Window> }
const pip = (window as Window & { documentPictureInPicture?: FloatingApi }).documentPictureInPicture
const canFloat = Boolean(pip && window.top === window)

async function floatingWindow(anc: boolean) {
  const view = await pip!.requestWindow({ width: 370, height: anc ? 260 : 135 })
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

export function MiniPlayer({ device: d, light }: { device: Device; light: boolean }) {
  const [view, setView] = useState<Window | null>(null)
  useEffect(() => () => view?.close(), [view])
  useEffect(() => {
    view?.document.documentElement.classList.toggle("light", light)
  }, [view, light])
  if (!canFloat) return null
  async function toggle() {
    if (view) {
      view.close()
      return
    }
    try {
      const next = await floatingWindow(d.profile.anc)
      next.addEventListener("pagehide", () => setView(null), { once: true })
      setView(next)
    } catch {
      d.warn("La mini-fenêtre n’est pas disponible dans ce navigateur.")
    }
  }
  const battery = d.state.battery
  return (
    <>
      <button
        className="round max-[480px]:hidden"
        title="Mini-fenêtre"
        aria-label="Mini-fenêtre"
        aria-pressed={!!view}
        onClick={toggle}
      >
        <PictureInPicture2 size={20} />
      </button>
      {view &&
        createPortal(
          <main className="space-y-4 p-4">
            <div className="row">
              <strong className="font-medium">{devices[d.model]}</strong>
              <span className="text-sm text-soft">{d.status === "live" ? "Connecté" : "Démo"}</span>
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
          </main>,
          view.document.body,
        )}
    </>
  )
}
