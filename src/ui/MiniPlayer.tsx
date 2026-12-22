import { useEffect, useState } from "react"
import { createPortal } from "react-dom"
import { PictureInPicture2 } from "lucide-react"
import type { Device } from "../device/useDevice"
import { devices } from "../device/models"
import type { Talk } from "../talk/useTalk"
import { MeterButton } from "../talk/MicroIndicator"
import { TalkButton } from "../talk/Talk"
import { NoiseModes } from "./Sound"

import { canFloat, floatingWindow } from "./floating"

export function MiniPlayer({ device: d, talk, light }: { device: Device; talk: Talk; light: boolean }) {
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
      const next = await floatingWindow(370, 265, "Nothing X Web")
      next.addEventListener(
        "pagehide",
        () => {
          talk.release("Bouton")
          setView(null)
        },
        { once: true },
      )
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
              <span className="text-sm text-soft">
                {d.status === "live" ? "Connecté" : d.status === "demo" ? "Démo" : "Connexion…"}
              </span>
            </div>
            <div className="row justify-start rounded-3xl bg-panel p-3">
              {d.profile.talk && (talk.meter.level === null || talk.active) && (
                <TalkButton talk={talk} />
              )}
              <div>
                {d.profile.talk && talk.meter.level !== null && !talk.active ? (
                  <MeterButton meter={talk.meter} />
                ) : d.profile.talk ? (
                  <p>
                    {talk.active ? "TALK actif" : "Push-to-talk"} ·{" "}
                    {talk.bridge?.target ?? "Test visuel"}
                  </p>
                ) : (
                  <p>Batterie</p>
                )}
                <div className="mt-1 flex gap-3 text-xs text-soft">
                  {(d.profile.stereo ? [6] : [2, 3, 4]).map((id) => (
                    <span key={id}>
                      {{ 2: "G", 3: "D", 4: "Boîtier", 6: "Batterie" }[id]}{" "}
                      {battery?.[id] ? battery[id].percent + "%" : "—"}
                    </span>
                  ))}
                </div>
              </div>
            </div>
            {d.profile.anc && <NoiseModes device={d} />}
          </main>,
          view.document.body,
        )}
    </>
  )
}
