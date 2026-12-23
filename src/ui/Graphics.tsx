import { memo } from "react"
import { Zap } from "lucide-react"
import { batteryLabels } from "../device/models"
import type { Battery } from "../device/settings"

export function Orbit() {
  return (
    <svg
      aria-hidden
      className="pointer-events-none absolute inset-0 size-full"
      viewBox="0 0 600 500"
      fill="none"
    >
      <g stroke="currentColor">
        <circle cx="300" cy="250" r="238" opacity=".17" />
        <circle cx="300" cy="250" r="218" strokeWidth="4" strokeDasharray="1 9" opacity=".34" />
        <circle cx="300" cy="250" r="165" opacity=".13" />
      </g>
      <circle cx="82" cy="155" r="6" fill="var(--color-accent)" />
      <circle cx="518" cy="345" r="4" fill="currentColor" />
    </svg>
  )
}

export function ProductStage({
  src,
  alt = "",
  compact = false,
}: {
  src: string
  alt?: string
  compact?: boolean
}) {
  return (
    <div
      className={
        "relative grid place-items-center " +
        (compact ? "h-52" : "h-[clamp(170px,27svh,260px)] sm:h-[360px]")
      }
    >
      {compact ? (
        <Orbit />
      ) : (
        <>
          <div className="absolute inset-0 hidden sm:block">
            <Orbit />
          </div>
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_closest-side,var(--ink),transparent)] opacity-20 sm:hidden" />
        </>
      )}
      <img
        src={src}
        alt={alt}
        className={
          "absolute size-[83%] object-contain drop-shadow-[0_16px_14px_#0003] " +
          (compact ? "" : "max-sm:size-[90%]")
        }
      />
    </div>
  )
}

type TileProps = { src: string; name: string; code: string; select: () => void }
export function ProductTile({ src, name, code, select }: TileProps) {
  return (
    <button
      onClick={select}
      className="group flex min-w-0 flex-col items-center rounded-[22px] bg-tile px-2 py-3 focus-visible:-outline-offset-3 max-sm:gap-2 max-sm:pt-4 max-sm:pb-3.5 sm:hover:bg-ink sm:hover:text-page"
    >
      <span className="relative grid h-[clamp(74px,26vw,114px)] w-full place-items-center sm:size-[84px] sm:rounded-full sm:bg-[#dedee0]">
        <img
          src={src}
          alt=""
          className="absolute size-[92%] object-contain drop-shadow-lg motion-safe:transition-transform sm:size-[82%] sm:drop-shadow-md sm:group-hover:scale-105"
        />
      </span>
      <span className="flex flex-1 items-center text-center text-sm font-medium leading-tight text-balance tracking-tight max-[350px]:text-[13px] sm:mt-2 sm:min-h-7 sm:tracking-normal">
        {name}
      </span>
      <span className="font-mono text-xs text-soft max-sm:sr-only sm:group-hover:text-page">{code}</span>
    </button>
  )
}

export function Gauge({ id, cell }: { id: number; cell?: Battery }) {
  const count = 40
  return (
    <div className="flex items-center gap-1 min-[364px]:gap-2 sm:gap-3">
      <svg viewBox="0 0 56 56" className="size-[clamp(32px,10.5vw,44px)] sm:size-14" aria-hidden>
        {Array.from({ length: count }, (_, i) => (
          <path
            key={i}
            d="M28 2v3"
            transform={"rotate(" + i * 9 + " 28 28)"}
            stroke={cell && cell.percent <= 15 ? "var(--color-accent)" : "currentColor"}
            opacity={cell && (cell.percent * count) / 100 > i ? 1 : 0.16}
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
      <div className="flex flex-col text-left">
        <span className="text-[11px] text-soft sm:text-[13px] sm:text-black/70">
          {batteryLabels[id]}
        </span>
        <b className="flex items-center justify-start gap-0.5 text-[17px] font-medium tracking-tight tabular-nums sm:text-2xl">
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
    for (let i = 0; i <= 72; i++) {
      const x = i / 72
      const y =
        49 +
        Math.sin(x * 13 + j * 0.16 + preset * 0.9) * Math.sin(Math.PI * x) * 30 +
        Math.cos(x * 21 - j * 0.13) * 9 +
        (j - 7) * 1.3
      points.push("M" + (i * 6 + 2) + " " + y.toFixed(1) + "h.01")
    }
    return (
      <path
        key={j}
        stroke={j === 6 ? "var(--color-accent)" : "currentColor"}
        strokeWidth={j === 6 ? 3 : 1.65}
        vectorEffect="non-scaling-stroke"
        opacity={j === 6 ? 1 : 0.7 - Math.abs(j - 6) * 0.085}
        d={points.join("")}
      />
    )
  })
  return (
    <svg
      viewBox="0 0 436 100"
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
