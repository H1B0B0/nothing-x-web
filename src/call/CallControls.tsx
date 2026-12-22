import { AudioLines, CircleStop, Maximize2, Mic, PhoneOff, Radio } from "lucide-react"
import type { Call } from "./useCall"

const labels = {
  waiting: "Accès au micro…",
  silent: "Silence",
  active: "Son détecté",
  interrupted: "Flux interrompu",
  denied: "Accès micro refusé",
  wrongInput: "Entrée Ear (3) introuvable",
  unavailable: "Suivi indisponible",
  expired: "Suivi terminé",
}

export function callLabel(call: Call) {
  switch (call.phase) {
    case "starting":
      return "Activation…"
    case "restoring":
      return "Restauration…"
    case "live":
      return labels[call.activity]
    case "error":
      return "Réglage non confirmé"
    default:
      return "Mode appel"
  }
}

export function CallPrompt({ call, start }: { call: Call; start: () => void }) {
  return (
    <section
      className="space-y-3 rounded-3xl bg-panel p-4 text-left shadow-lg"
      aria-label="Suggestion d’appel"
    >
      <div className="flex items-center gap-2 font-medium">
        <Radio className="text-accent" size={20} /> Passer en talkie-walkie ?
      </div>
      <p className="text-sm text-soft">
        La connexion audio des Ear (3) a changé. Activez le Super Mic et l’indicateur sonore local pour
        cet appel.
      </p>
      <div className="flex gap-2">
        <button className="pill flex-1 bg-ink text-page" onClick={start}>
          Oui
        </button>
        <button className="pill flex-1" onClick={call.suggestion.dismiss}>
          Plus tard
        </button>
      </div>
    </section>
  )
}

export function CallControls({
  call,
  start,
  walkie,
  expand,
}: {
  call: Call
  start: () => void
  expand?: () => void
  walkie: boolean
}) {
  if (call.suggestion.offer) return <CallPrompt call={call} start={start} />
  const live = call.phase === "live"
  const sound = live && call.activity === "active"
  const Icon = sound ? AudioLines : live ? Mic : Radio
  return (
    <section className="space-y-3 rounded-3xl bg-panel p-4 text-sm">
      <div className="row">
        <div className="flex min-w-0 items-center gap-3">
          <span
            className={
              "grid size-10 shrink-0 place-items-center rounded-full " +
              (sound ? "bg-accent text-white" : "bg-tile")
            }
          >
            <Icon size={20} />
          </span>
          <div>
            <p className="text-xs text-soft">{walkie ? "Talkie-walkie activé" : "Ear (3) · TALK"}</p>
            <p className="font-medium">{callLabel(call)}</p>
          </div>
        </div>
        {expand ? (
          <button
            className="round shrink-0 bg-tile"
            onClick={expand}
            aria-label="Agrandir le menu"
            title="Agrandir le menu"
          >
            <Maximize2 size={17} />
          </button>
        ) : (
          live && (
            <button
              className="round shrink-0 bg-tile"
              title="Arrêter l’indicateur"
              aria-label="Arrêter l’indicateur"
              onClick={call.stop}
            >
              <CircleStop size={18} />
            </button>
          )
        )}
      </div>
      {live ? (
        <p className="text-xs text-soft">
          Le silence ne confirme pas la coupure du micro. Suivi local de 30 min.
        </p>
      ) : (
        !call.pending && (
          <button className="pill w-full bg-ink text-page" disabled={!call.ready} onClick={start}>
            {walkie ? "Suivre l’activité micro" : "Activer TALK et suivre le micro"}
          </button>
        )
      )}
      {call.restore && !call.pending && (
        <button
          className="pill flex w-full items-center justify-center gap-2"
          title="Rétablir les réglages précédents"
          onClick={call.finish}
        >
          <PhoneOff size={16} /> Fin d’appel
        </button>
      )}
    </section>
  )
}
