import { useEffect } from "react"
import { BellRing } from "lucide-react"
import { available, positions } from "../device/finder"
import { devices } from "../device/models"
import type { Device } from "../device/useDevice"

const labels: Record<number, string> = {
  2: "Gauche",
  3: "Droite",
  5: "Les deux écouteurs",
  6: "Appareil",
}
export function Finder({ device: d }: { device: Device }) {
  const session = d.active!.session
  const targets = positions(d.model)
  const { finder } = d.state
  useEffect(() => {
    const stop = () => session.stopFinding()
    const hidden = () => {
      if (document.hidden) stop()
    }
    window.addEventListener("pagehide", stop)
    document.addEventListener("visibilitychange", hidden)
    return () => {
      window.removeEventListener("pagehide", stop)
      document.removeEventListener("visibilitychange", hidden)
      stop()
    }
  }, [session])
  if (!targets.length) return null
  return (
    <details
      className="rounded-3xl bg-tile px-5 py-4 text-sm"
      onToggle={(e) => {
        if (!e.currentTarget.open) session.stopFinding()
      }}
    >
      <summary className="cursor-pointer font-medium">Retrouver mon appareil</summary>
      <p className="mt-4 leading-relaxed text-soft">
        Son très fort. Éloignez l’appareil des oreilles de toute personne. L’application demandera
        l’arrêt après 8 s. Si le Bluetooth est coupé, la sonnerie peut continuer.
      </p>
      <div className="mt-4 flex gap-2">
        {finder?.position ? (
          <button className="pill w-full bg-accent text-white" onClick={() => session.stopFinding()}>
            Arrêter la sonnerie
          </button>
        ) : (
          targets.map((id) => (
            <button
              key={id}
              disabled={!available(d.model, d.state, id)}
              className="pill flex flex-1 items-center justify-center gap-2 bg-ink text-page disabled:opacity-40"
              onClick={() => {
                if (
                  window.confirm(
                    devices[d.model] +
                      " · " +
                      labels[id] +
                      "\nSon très fort. L’appareil est-il éloigné des oreilles de tout le monde ? Confirmez pour le faire sonner.",
                  )
                )
                  session.find(id)
              }}
            >
              <BellRing size={16} />
              {labels[id]}
            </button>
          ))
        )}
      </div>
      <p className="mt-3 text-xs text-soft" role="status">
        {finder?.message ?? "Seuls les éléments détectés et hors charge peuvent sonner."}
      </p>
    </details>
  )
}
