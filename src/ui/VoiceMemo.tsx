import { useEffect, useRef, useState } from "react"
import { earInput, isEar3 } from "../call/audio"
import type { State } from "../device/settings"

type Capture = { abort: AbortController; finish?: () => void }
export function VoiceMemo({
  model,
  request,
}: {
  model: "B173" | "B190"
  request: State["memoRequest"]
}) {
  const active = useRef<Capture | null>(null)
  const [phase, setPhase] = useState<"idle" | "pending" | "recording" | "saving">("idle")
  const [url, setUrl] = useState("")
  const [error, setError] = useState("")
  const label = model === "B173" ? "Ear (3)" : "Ear (3a)"
  function discard() {
    active.current?.abort.abort()
    active.current = null
    setPhase("idle")
    setError("")
    setUrl("")
  }
  useEffect(() => {
    function hide() {
      if (document.hidden && active.current) discard()
    }
    document.addEventListener("visibilitychange", hide)
    window.addEventListener("pagehide", discard)
    return () => {
      document.removeEventListener("visibilitychange", hide)
      window.removeEventListener("pagehide", discard)
      active.current?.abort.abort()
    }
  }, [])
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url)
    },
    [url],
  )
  // A device request never opens a microphone. A stop request only affects a running note.
  useEffect(() => {
    if (request?.kind === "stop" && Date.now() - request.at < 3000) active.current?.finish?.()
  }, [request])
  async function start() {
    if (active.current || document.hidden || url) return
    const capture: Capture = { abort: new AbortController() }
    active.current = capture
    const signal = capture.abort.signal
    setPhase("pending")
    setError("")
    function fail() {
      if (signal.aborted) return
      discard()
      setError("Enregistrement indisponible. Vérifiez le micro " + label + " et les autorisations.")
    }
    try {
      const stream = await earInput(
        signal,
        model === "B173" ? isEar3 : (name) => /\bear\s*\(?3a\b/i.test(name),
      )
      if (signal.aborted) return
      if (!stream) return fail()
      let timer: number | undefined
      signal.addEventListener(
        "abort",
        () => {
          clearTimeout(timer)
          stream.getTracks().forEach((track) => track.stop())
        },
        { once: true },
      )
      stream.getAudioTracks()[0].addEventListener("ended", fail, { signal })
      const recorder = new MediaRecorder(stream, {
        mimeType: "audio/webm;codecs=opus",
        audioBitsPerSecond: 64000,
      })
      const parts: Blob[] = []
      recorder.addEventListener("error", fail, { signal })
      recorder.addEventListener(
        "dataavailable",
        (e) => {
          if (e.data.size) parts.push(e.data)
        },
        { signal },
      )
      recorder.addEventListener(
        "stop",
        () => {
          if (!parts.length) return fail()
          const note = new Blob(parts, { type: recorder.mimeType })
          capture.abort.abort()
          active.current = null
          setPhase("idle")
          setUrl(URL.createObjectURL(note))
        },
        { signal },
      )
      capture.finish = () => {
        if (recorder.state !== "recording") return
        setPhase("saving")
        recorder.stop()
        stream.getTracks().forEach((track) => track.stop())
      }
      recorder.start()
      setPhase("recording")
      timer = window.setTimeout(capture.finish, 60000)
    } catch {
      fail()
    }
  }
  if (!globalThis.MediaRecorder?.isTypeSupported("audio/webm;codecs=opus") || !navigator.mediaDevices)
    return null
  return (
    <section className="space-y-3 border-t border-soft/20 pt-5">
      <h3>Note vocale locale</h3>
      <p className="text-xs leading-relaxed text-soft">
        Micro {label} · 60 s maximum. Le navigateur peut ouvrir brièvement le micro par défaut pour
        identifier les entrées. Aucun envoi vers Essential Space. Gardez cette fenêtre visible et
        téléchargez la note avant de fermer les réglages.
      </p>
      {request && (
        <p className="text-xs text-soft">
          Dernière demande des écouteurs · {request.kind === "start" ? "Enregistrer" : "Arrêter"} ·{" "}
          {new Date(request.at).toLocaleTimeString("fr-FR")}
        </p>
      )}
      {url ? (
        <>
          <audio className="w-full" controls src={url} />
          <a className="pill bg-tile" download="Nothing-X-note.webm" href={url}>
            Télécharger la note
          </a>
        </>
      ) : phase === "idle" ? (
        <button className="pill bg-tile" onClick={() => void start()}>
          Enregistrer une note
        </button>
      ) : (
        <p role="status">
          {phase === "pending"
            ? "Accès au micro…"
            : phase === "recording"
              ? "● Enregistrement en cours"
              : "Préparation…"}
        </p>
      )}
      {phase === "recording" && (
        <button className="pill bg-ink text-page" onClick={() => active.current?.finish?.()}>
          Terminer la note
        </button>
      )}
      {(url || phase !== "idle") && (
        <button className="pill bg-tile" onClick={discard}>
          {url ? "Effacer la note" : "Annuler la note"}
        </button>
      )}
      {error && <p role="status">{error}</p>}
    </section>
  )
}
