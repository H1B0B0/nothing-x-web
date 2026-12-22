import { useEffect, useRef, useState } from "react"

// Visual feedback only. Never infer a key, button or remote mute state from sound.
export function useMeter(enabled: boolean, warn: (message: string) => void) {
  const [level, setLevel] = useState<number | null>(null)
  const [waiting, setWaiting] = useState(false)
  const cleanup = useRef<(() => void) | null>(null)

  const clock = useRef(window as Window)
  const reschedule = useRef<(() => void) | null>(null)
  function setClock(view: Window) {
    clock.current = view
    reschedule.current?.()
  }
  function stop() {
    cleanup.current?.()
    cleanup.current = null
    clock.current = window
    setLevel(null)
    setWaiting(false)
  }
  useEffect(() => {
    window.addEventListener("pagehide", stop)
    return () => {
      window.removeEventListener("pagehide", stop)
      stop()
    }
  }, [enabled])

  async function start() {
    if (!enabled || cleanup.current) return
    let stream: MediaStream | undefined
    let context: AudioContext | undefined
    let cancelTimer: (() => void) | undefined
    let cancelled = false
    const lost = () => {
      if (cancelled) return
      stop()
      warn("Entrée audio modifiée. Le niveau du micro a été désactivé.")
    }
    cleanup.current = () => {
      cancelled = true
      cancelTimer?.()
      reschedule.current = null
      navigator.mediaDevices?.removeEventListener("devicechange", lost)
      stream?.getTracks().forEach((track) => track.stop())
      void context?.close()
    }
    setWaiting(true)
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { noiseSuppression: false, echoCancellation: false, autoGainControl: false },
      })
      if (cancelled) {
        stream.getTracks().forEach((track) => track.stop())
        return
      }
      const track = stream.getAudioTracks()[0]
      if (!track || !/\bear\s*\(3\)(?!\w)/i.test(track.label)) {
        stop()
        warn("Choisissez les Ear (3) comme micro dans le navigateur, puis réessayez.")
        return
      }
      track.addEventListener("ended", lost, { once: true })
      navigator.mediaDevices.addEventListener("devicechange", lost)
      context = new AudioContext()
      const analyser = context.createAnalyser()
      analyser.fftSize = 4096
      context.createMediaStreamSource(stream).connect(analyser)
      const pcm = new Float32Array(analyser.fftSize)
      await context.resume()
      if (cancelled) return
      setWaiting(false)
      setLevel(0)
      let previous = 0
      function measure() {
        if (cancelled) return
        if (track.readyState !== "live" || track.muted || context?.state !== "running") return lost()
        analyser.getFloatTimeDomainData(pcm)
        let peak = 0
        for (const sample of pcm) peak = Math.max(peak, Math.abs(sample))
        const current = peak < 0.003 ? 0 : Math.min(7, Math.ceil(10 * Math.sqrt(peak)))
        setLevel(Math.max(current, previous))
        previous = current
      }
      reschedule.current = () => {
        cancelTimer?.()
        const view = clock.current
        const timer = view.setInterval(measure, 80)
        cancelTimer = () => view.clearInterval(timer)
      }
      reschedule.current()
    } catch {
      if (cancelled) return
      stop()
      warn("Micro indisponible. Vérifiez l’autorisation du navigateur.")
    }
  }
  return {
    level,
    waiting,
    start,
    stop,
    setClock,
    unavailable: () => warn("Impossible de détacher le voyant dans ce navigateur."),
  }
}
