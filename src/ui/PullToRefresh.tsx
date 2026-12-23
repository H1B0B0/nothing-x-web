import { useEffect, useEffectEvent, useState } from "react"
import { RefreshCw } from "lucide-react"

const threshold = 84

export function PullToRefresh({ refresh }: { refresh: () => unknown }) {
  const request = useEffectEvent(refresh)
  const [pull, setPull] = useState<number | "loading" | "error">(0)

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    const options = { passive: true, signal }
    let origin: Touch | undefined
    let distance = 0
    let busy = false
    let timer: number | undefined

    function cancel() {
      origin = undefined
      distance = 0
      if (!busy) setPull(0)
    }
    function start(event: TouchEvent) {
      cancel()
      if (busy || window.scrollY > 0 || event.touches.length !== 1) return
      if (
        event.target instanceof Element &&
        event.target.closest(
          "dialog, button, a, input, select, textarea, summary, [contenteditable], [role=slider]",
        )
      )
        return
      origin = event.touches[0]
    }
    function move(event: TouchEvent) {
      if (!origin) return
      const touch = event.touches[0]
      if (window.scrollY > 0 || event.touches.length !== 1 || touch.identifier !== origin.identifier)
        return cancel()
      const y = touch.clientY - origin.clientY
      const x = Math.abs(touch.clientX - origin.clientX)
      if (Math.max(x, Math.abs(y)) < 8 && !distance) return
      if (y <= 0 || x > y * 0.75) return cancel()
      distance = Math.min(y, threshold)
      setPull(distance)
    }
    async function end(event: TouchEvent) {
      if (!origin || event.touches.length || distance < threshold || window.scrollY > 0) return cancel()
      origin = undefined
      busy = true
      setPull("loading")
      let delay = 1200
      try {
        await request()
      } catch {
        if (signal.aborted) return
        setPull("error")
        delay = 2200
      }
      if (!signal.aborted)
        timer = window.setTimeout(() => {
          busy = false
          setPull(0)
        }, delay)
    }

    // Standalone CSS disables native page refresh. Keep scrolling fully passive.
    window.addEventListener("touchstart", start, options)
    window.addEventListener("touchmove", move, options)
    window.addEventListener("touchcancel", cancel, options)
    window.addEventListener("touchend", end, options)
    document.addEventListener("visibilitychange", cancel, options)
    return () => {
      controller.abort()
      clearTimeout(timer)
    }
  }, [])

  if (!pull) return null
  const progress = typeof pull === "number" ? pull / threshold : 1
  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-0 top-[calc(12px+env(safe-area-inset-top))] z-30 mx-auto flex w-fit items-center gap-2 rounded-full bg-ink px-4 py-2.5 text-sm font-medium text-page shadow-lg"
      style={{ transform: "translateY(" + (progress - 1) * 55 + "px)" }}
    >
      <RefreshCw
        aria-hidden
        size={16}
        className={pull === "loading" ? "motion-safe:animate-spin" : ""}
        style={{ transform: "rotate(" + progress * 360 + "deg)" }}
      />
      {pull === "loading"
        ? "Actualisation…"
        : pull === "error"
          ? "Actualisation impossible"
          : pull === threshold
            ? "Relâchez pour actualiser"
            : "Tirez pour actualiser"}
    </div>
  )
}
