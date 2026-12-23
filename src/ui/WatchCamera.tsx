import { useEffect, useEffectEvent, useRef } from "react"
import { X } from "lucide-react"
import type { QRCanvas } from "qr/dom.js"

type Props = {
  onCode: (code: string) => void
  onStop: (message?: string) => void
}

export function WatchCamera({ onCode, onStop }: Props) {
  const preview = useRef<HTMLVideoElement>(null)
  const report = useEffectEvent(onCode)
  const cancel = useEffectEvent(onStop)

  useEffect(() => {
    const video = preview.current!
    let stream: MediaStream | undefined
    let reader: QRCanvas | undefined
    let stopped = false
    let frame: number | undefined
    const deadline = window.setTimeout(
      () => stop("Scan terminé après une minute. Réessayez ou choisissez une photo."),
      60_000,
    )

    function release() {
      if (stopped) return
      stopped = true
      clearTimeout(deadline)
      clearTimeout(frame)
      document.removeEventListener("visibilitychange", hide)
      window.removeEventListener("pagehide", hide)
      stream?.getTracks().forEach((track) => {
        track.removeEventListener("ended", lost)
        track.stop()
      })
      video.srcObject = null
      reader?.clear()
    }
    function stop(message?: string) {
      if (stopped) return
      release()
      cancel(message)
    }
    function hide(event: Event) {
      if (document.hidden || event.type === "pagehide") stop()
    }
    function lost() {
      stop("Caméra indisponible. Réessayez ou choisissez une photo.")
    }

    async function readFrame() {
      if (stopped || !reader) return
      const { videoWidth: w, videoHeight: h } = video
      if (video.readyState >= 2 && w && h) {
        // Match the square preview. Decode one frame at a time, even on slower phones.
        const scale = Math.min(1, 640 / Math.min(w, h))
        const code = await reader.drawImage(video, Math.round(h * scale), Math.round(w * scale))
        if (stopped) return
        if (typeof code === "string") {
          release()
          report(code)
          return
        }
      }
      frame = window.setTimeout(() => readFrame().catch(lost), 200)
    }

    async function start() {
      if (document.hidden) return stop()
      const camera = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
      })
      // A browser permission prompt can outlive the panel that requested it.
      if (stopped) {
        camera.getTracks().forEach((track) => track.stop())
        return
      }
      stream = camera
      const [track] = camera.getVideoTracks()
      if (track?.readyState !== "live") return lost()
      track.addEventListener("ended", lost)
      video.srcObject = camera
      const [{ QRCanvas }] = await Promise.all([import("qr/dom.js"), video.play()])
      if (stopped) return
      reader = new QRCanvas({}, { cropToSquare: true, async: true, timeLimit: 12 })
      await readFrame()
    }

    document.addEventListener("visibilitychange", hide)
    window.addEventListener("pagehide", hide)
    start().catch((error) => {
      if (error instanceof DOMException && ["NotAllowedError", "SecurityError"].includes(error.name))
        stop("Accès à la caméra refusé. Vous pouvez choisir une photo.")
      else lost()
    })
    return release
  }, [])

  return (
    <div className="space-y-3">
      <p className="text-center text-soft" role="status">
        Centrez le QR de la montre dans le cadre.
      </p>
      <div className="relative mx-auto aspect-square w-full max-w-[300px] overflow-hidden rounded-3xl bg-black">
        <video
          ref={preview}
          className="size-full object-cover"
          muted
          playsInline
          aria-label="Aperçu de la caméra"
        />
        <div
          aria-hidden
          className="absolute inset-[12%] rounded-2xl border-2 border-white/90 shadow-[0_0_0_180px_#0005]"
        />
      </div>
      <button
        className="pill flex w-full items-center justify-center gap-2 bg-page"
        onClick={() => onStop()}
      >
        <X size={18} aria-hidden /> Arrêter le scan
      </button>
    </div>
  )
}
