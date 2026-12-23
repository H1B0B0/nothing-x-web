import { useEffect, useRef, useState } from "react"
import type { Session } from "../device/cmf/session"

// The player owns the command channel while open. Coalesce playback events
// while an acknowledgement is in flight, and never forward filenames.
export function CmfPlayer({
  session,
  dismiss,
  exit,
}: {
  session: Session
  dismiss: boolean
  exit: () => void
}) {
  const audio = useRef<HTMLAudioElement>(null)
  const [files, setFiles] = useState<File[]>([])
  const [index, setIndex] = useState(0)
  const [notice, setNotice] = useState("")
  const [closing, setClosing] = useState(false)
  const close = useRef<() => void>(exit)
  useEffect(() => {
    const player = audio.current!
    if (!files.length) return
    let disposed = false,
      stopping = false,
      dirty = false,
      sending = false,
      track = 0,
      url = ""
    player.volume = 0.25
    function select(i: number) {
      if (url) URL.revokeObjectURL(url)
      track = (i + files.length) % files.length
      setIndex(track)
      url = URL.createObjectURL(files[track])
      player.src = url
      void player.play().catch(() => {
        if (!disposed)
          setNotice("Démarrez la lecture avec le bouton du lecteur ou choisissez un fichier compatible.")
      })
    }
    async function publish() {
      dirty = true
      if (sending || disposed) return
      sending = true
      try {
        while (dirty && !disposed) {
          dirty = false
          const last = stopping
          await session.player(last ? 0 : player.paused ? 1 : 2, player.volume, track)
          if (last) break
        }
      } catch {
        if (!disposed) setNotice("La montre n’a pas confirmé le dernier état de lecture.")
      } finally {
        sending = false
        if (stopping && !disposed) exit()
      }
    }
    close.current = () => {
      stopping = true
      setClosing(true)
      player.pause()
      void publish()
    }
    function next() {
      select(track + 1)
    }
    session.listenPlayer((command) => {
      if (stopping || document.hidden) return
      switch (command) {
        case 1:
          player.pause()
          break
        case 257:
          void player.play().catch(() => setNotice("Appuyez sur lecture dans la PWA."))
          break
        case 2:
          select(track - 1)
          break
        case 258:
          next()
          break
        case 3:
          player.volume = Math.max(0, player.volume - 0.05)
          break
        case 259:
          if (player.volume < 0.5) player.volume = Math.min(0.5, player.volume + 0.05)
          break
      }
    })
    const events = ["play", "pause", "volumechange", "loadedmetadata"]
    events.forEach((event) => player.addEventListener(event, publish))
    player.addEventListener("ended", next)
    select(0)
    return () => {
      disposed = true
      events.forEach((event) => player.removeEventListener(event, publish))
      player.removeEventListener("ended", next)
      player.pause()
      player.removeAttribute("src")
      player.load()
      URL.revokeObjectURL(url)
      try {
        session.listenPlayer()
      } catch {
        /* Already disconnected. */
      }
    }
  }, [files, session])
  // A folded settings panel leaves a saved session connected. Send the
  // same final player state as the close button, after any pending write.
  useEffect(() => {
    if (dismiss && !closing) close.current()
  }, [dismiss, closing])
  return (
    <section className="space-y-3">
      <h3>Lecteur musical</h3>
      <p className="text-xs leading-relaxed text-soft">
        Choisissez des fichiers audio pour lancer la lecture. La montre pilote uniquement ce lecteur.
        Elle reçoit le numéro de piste, l’état de lecture et le volume. Hausse du volume à distance
        limitée à 50 %.
      </p>
      {!files.length ? (
        <input
          type="file"
          aria-label="Pistes locales"
          className="block w-full text-sm file:mr-3 file:rounded-xl file:bg-tile file:p-3"
          multiple
          accept="audio/*"
          onChange={(event) => {
            const list = Array.from(event.currentTarget.files ?? []).filter((file) =>
              file.type.startsWith("audio/"),
            )
            if (list.length > 0 && list.length <= 100) setFiles(list)
            else setNotice("Sélectionnez entre 1 et 100 pistes audio.")
          }}
        />
      ) : (
        <p className="break-all">
          {index + 1} / {files.length} · {files[index].name}
        </p>
      )}
      <audio aria-label="Lecture locale" className="w-full" ref={audio} controls={files.length > 0} />
      {notice && <p role="status">{notice}</p>}
      <button className="pill bg-tile" disabled={closing} onClick={() => close.current()}>
        Quitter le lecteur
      </button>
    </section>
  )
}
