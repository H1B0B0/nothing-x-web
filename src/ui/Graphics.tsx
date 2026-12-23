import { memo } from "react"
import { Zap } from "lucide-react"
import { batteryLabels } from "../device/models"
import type { Battery } from "../device/settings"

export function Gauge({ id, cell }: { id: number; cell?: Battery }) {
  const count = 40
  return (
    <div className="flex flex-col items-center gap-2 sm:flex-row sm:gap-3">
      <svg viewBox="0 0 56 56" className="size-12 sm:size-14" aria-hidden>
        {Array.from({ length: count }, (_, i) => (
          <path
            key={i}
            d="M28 2v3"
            transform={"rotate(" + i * 9 + " 28 28)"}
            stroke={cell && (cell.percent * count) / 100 > i ? "currentColor" : "#0002"}
            strokeWidth="2"
            strokeLinecap="round"
          />
        ))}
        <g
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinejoin="round"
          strokeLinecap="round"
          transform={id === 3 ? "translate(56 0) scale(-1 1)" : undefined}
        >
          {id === 4 ? (
            <>
              <rect x="17" y="19" width="22" height="18" rx="6" />
              <path d="M18 25h20m-11 4h2" />
            </>
          ) : id === 7 ? (
            <>
              <rect x="20" y="15" width="16" height="26" rx="3" />
              <circle cx="28" cy="31" r="5" />
            </>
          ) : id === 6 ? (
            <path d="M18 33v-6a10 10 0 0 1 20 0v6m-20 0h4v-6h-4m20 6h-4v-6h4" />
          ) : (
            <>
              <path d="M27 29a6 6 0 1 1 6-6v14a2 2 0 0 1-4 0V27" />
              <path d="M23 22v3m6-4 1 1" />
            </>
          )}
        </g>
      </svg>
      <div className="flex flex-col text-center sm:text-left">
        <span className="text-[13px] text-black/60">{batteryLabels[id]}</span>
        <b className="flex items-center justify-center gap-1 text-[21px] font-medium tracking-tight sm:justify-start">
          {cell ? cell.percent + "%" : "—"}
          {cell?.charging && <Zap size={14} fill="currentColor" aria-label="En charge" />}
        </b>
      </div>
    </div>
  )
}

export const Wave = memo(function Wave({ preset = 0, compact }: { preset?: number; compact?: boolean }) {
  const paths = Array.from({ length: 14 }, (_, j) => {
    const points = []
    for (let i = 0; i <= 86; i++) {
      const x = i / 86
      const y =
        49 +
        Math.sin(x * 13 + j * 0.16 + preset * 0.9) * Math.sin(Math.PI * x) * 30 +
        Math.cos(x * 21 - j * 0.13) * 9 +
        (j - 7) * 1.3
      points.push("M" + (i * 5 + 2) + " " + y.toFixed(1) + "h.01")
    }
    return (
      <path
        key={j}
        stroke={j === 6 ? "var(--color-accent)" : "currentColor"}
        strokeWidth={j === 6 ? 3.9 : 2.3}
        opacity={j === 6 ? 1 : 0.74 - Math.abs(j - 6) * 0.09}
        d={points.join("")}
      />
    )
  })
  return (
    <svg
      viewBox="0 0 434 100"
      preserveAspectRatio="none"
      className={compact ? "my-2 h-14 w-full" : "my-2 h-24 w-full"}
      strokeLinecap="round"
      aria-hidden
    >
      {paths.filter((_, i) => i !== 6)}
      {paths[6]}
    </svg>
  )
})
