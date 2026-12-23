import { BellRing, Smartphone } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import type { Session } from "../device/cmf/session"

const help = {
  off: "Autorisez la montre à faire sonner cet appareil pendant 4 s, uniquement dans cette fenêtre visible. Le son peut sortir dans vos écouteurs.",
  arming: "Activation…",
  ready:
    "En attente d’une demande. Sur la montre, lancez la recherche du téléphone. Gardez cette fenêtre visible.",
  waiting:
    "Aucune demande de sonnerie reçue. Gardez cette fenêtre visible et réessayez sur la montre. Si elle demande toujours une connexion à l’application, utilisez Nothing X.",
  received:
    "Demande reçue. Sur la montre, lancez la recherche du téléphone pour le faire sonner à nouveau.",
  unavailable: "Son indisponible. Vérifiez la sortie audio et réessayez.",
}
type State = keyof typeof help | "ringing"

// Schedule the end on the audio clock as well as a wall-clock timeout.
function play(audio: AudioContext) {
  const tone = audio.createOscillator()
  const level = audio.createGain()
  const start = audio.currentTime
  for (let i = 0; i < 8; i++) {
    const at = start + i * 0.5
    tone.frequency.setValueAtTime(i % 2 ? 880 : 660, at)
    level.gain.setValueAtTime(0, at)
    level.gain.linearRampToValueAtTime(0.035, at + 0.025)
    level.gain.linearRampToValueAtTime(0, at + 0.35)
  }
  tone.connect(level).connect(audio.destination)
  tone.start(start)
  tone.stop(start + 4)
  return () => {
    tone.disconnect()
    level.disconnect()
  }
}

function arm(session: Session, update: (state: State) => void) {
  const audio = new AudioContext()
  let closed = false
  let next = 0
  let pressed = false
  let unsubscribe: (() => void) | undefined
  let silence: (() => void) | undefined
  let timer = window.setTimeout(fail, 4000)

  function stop() {
    clearTimeout(timer)
    silence?.()
    silence = undefined
    if (!closed) update("received")
  }
  function close() {
    if (closed) return
    closed = true
    stop()
    unsubscribe?.()
    audio.onstatechange = null
    void audio.close().catch(() => {})
  }
  function fail() {
    if (closed) return
    close()
    update("unavailable")
  }
  function receive(start: boolean) {
    if (closed || document.hidden || start === pressed) return
    if (!start) {
      pressed = false
      return stop()
    }
    if (performance.now() < next) return
    if (audio.state !== "running") return fail()
    try {
      clearTimeout(timer)
      pressed = true
      next = performance.now() + 10000
      silence = play(audio)
      timer = window.setTimeout(stop, 4000)
      update("ringing")
    } catch {
      fail()
    }
  }
  void audio
    .resume()
    .then(() => {
      if (closed) return
      clearTimeout(timer)
      if (document.hidden || audio.state !== "running") return fail()
      audio.onstatechange = () => {
        if (audio.state !== "running") fail()
      }
      unsubscribe = session.listenFinder(receive)
      update("ready")
      timer = window.setTimeout(() => update("waiting"), 15000)
    })
    .catch(fail)
  return close
}

export function CmfFinder({ session, show }: { session: Session; show: boolean }) {
  const [state, setState] = useState<State>("off")
  const release = useRef<(() => void) | undefined>(undefined)
  const active = state !== "off" && state !== "unavailable"
  const ringing = state === "ringing"
  function disable() {
    release.current?.()
    release.current = undefined
    setState("off")
  }
  useEffect(() => {
    const hide = () => {
      if (document.hidden) disable()
    }
    document.addEventListener("visibilitychange", hide)
    window.addEventListener("pagehide", disable)
    return () => {
      document.removeEventListener("visibilitychange", hide)
      window.removeEventListener("pagehide", disable)
      release.current?.()
    }
  }, [session])
  if (!show && !active) return null
  return (
    <div className={ringing ? "sticky top-2 z-20 rounded-2xl bg-tile p-3" : "space-y-1"}>
      <div className="row gap-3">
        <div className="flex items-center gap-2 font-medium" aria-live="polite">
          {ringing ? <BellRing className="text-accent" size={18} /> : <Smartphone size={18} />}
          {ringing ? "Sonnerie en cours" : "Retrouver cet appareil"}
        </div>
        <button
          className="pill shrink-0 bg-ink text-page"
          aria-label={
            active ? "Arrêter et désactiver la sonnerie" : "Activer la sonnerie depuis la montre"
          }
          onClick={() => {
            if (active) return disable()
            if (document.hidden) return
            try {
              setState("arming")
              release.current = arm(session, setState)
            } catch {
              setState("unavailable")
            }
          }}
        >
          {ringing ? "Arrêter" : active ? "Désactiver" : "Activer"}
        </button>
      </div>
      {!ringing && (
        <p className="text-xs leading-relaxed text-soft" aria-live="polite">
          {help[state]}
        </p>
      )}
    </div>
  )
}
