import { useEffect, useState } from "react"
import { HeartPulse } from "lucide-react"
import { useTransferWakeLock } from "./useTransferWakeLock"
import type { Session } from "../device/cmf/session"

type Sample = { bpm: number; time: number }

// Only 0053 records with a watch timestamp at or after opt-in count here.
// Listening does not start the optical sensor or consume stored history.
export function CmfPulse({
  session,
  busy,
  sample,
  onSample,
}: {
  session: Session
  busy: boolean
  sample?: Sample
  onSample: (sample: Sample) => void
}) {
  const [state, setState] = useState<"idle" | "listening" | "expired">("idle")
  const listening = state === "listening"
  useTransferWakeLock(listening && !busy)
  useEffect(() => {
    if (!listening) return
    const release = session.listenPulse((value) => {
      onSample(value)
      setState("idle")
    })
    const timer = setTimeout(() => setState("expired"), 90000)
    return () => {
      clearTimeout(timer)
      release()
    }
  }, [session, listening, onSample])

  return (
    <div className="space-y-3 rounded-3xl bg-tile p-4">
      <div className="flex items-center gap-2 font-medium">
        <HeartPulse size={20} className="text-accent" aria-hidden />
        Pouls au poignet
      </div>
      {sample && (
        <div role="status" className="tabular-nums">
          <p className="text-3xl font-medium">{sample.bpm} bpm</p>
          <p className="mt-1 text-xs text-soft">
            Mesuré à {new Date(sample.time * 1000).toLocaleTimeString("fr-FR")}
          </p>
        </div>
      )}
      <p className="leading-relaxed text-soft" role="status">
        {listening
          ? "Écoute active pendant 90 s. Ouvrez « Fréquence cardiaque » sur la montre et gardez le poignet immobile. Si seul le cadran affiche un chiffre, synchronisez vos mesures."
          : state === "expired"
            ? "Aucun nouveau pouls reçu. Dès que la montre affiche un résultat, synchronisez vos mesures."
            : sample
              ? "Pouls reçu de la montre. Vous pouvez relancer l’écoute pour une autre mesure."
              : "Lancez l’écoute ici, puis ouvrez « Fréquence cardiaque » sur la montre. Le capteur démarre au poignet."}
      </p>
      <button
        className="pill w-full bg-panel"
        disabled={busy && !listening}
        onClick={() => setState(listening ? "idle" : "listening")}
      >
        {listening ? "Arrêter l’écoute du pouls" : "Écouter le pouls CMF"}
      </button>
    </div>
  )
}
