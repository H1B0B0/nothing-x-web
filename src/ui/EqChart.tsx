import { memo } from "react"
import { response } from "../device/eqCurve"
import type { Band } from "../device/bands"

export const EqChart = memo(function EqChart({
  values,
  compare,
  precision = false,
}: {
  values: Band[]
  compare?: Band[]
  precision?: boolean
}) {
  const high = precision
    ? [...values, ...(compare ?? [])].some((band) => band.frequency > 10000)
      ? 15000
      : 10000
    : 20000
  const low = precision ? 5000 : 20
  const current = response(values, low, high)
  const before = compare?.length ? response(compare, low, high) : []
  const limit = Math.max(
    6,
    Math.ceil(Math.max(...[...current, ...before].map(({ db }) => Math.abs(db))) - 1e-6),
  )
  const path = (points: typeof current) =>
    points
      .map(({ hz, db }, i) => {
        const x = 4 + (272 * Math.log(hz / low)) / Math.log(high / low)
        return (i ? "L" : "M") + x.toFixed(2) + " " + (46 - (41 * db) / limit).toFixed(2)
      })
      .join("")
  return (
    <figure className="my-2">
      <svg viewBox="0 0 280 92" className="w-full" role="img" aria-label="Réponse estimée des filtres">
        <path
          stroke="currentColor"
          opacity=".19"
          strokeDasharray="1 5"
          d="M4 5H276 M4 25H276 M4 67H276 M4 87H276 M72 5V87 M140 5V87 M208 5V87"
        />
        <path d="M4 46H276" stroke="currentColor" opacity=".28" />
        {before.length > 0 && (
          <path d={path(before)} fill="none" stroke="currentColor" strokeDasharray="3 4" opacity=".7" />
        )}
        <path
          d={path(current)}
          stroke="currentColor"
          className="text-accent"
          strokeWidth="2"
          strokeLinejoin="round"
          fill="none"
        />
      </svg>
      <figcaption className="row font-mono text-xs text-soft">
        <span>{precision ? "5 kHz" : "20 Hz"}</span>
        <span>± {limit} dB</span>
        <span>{precision ? (high === 15000 ? "15 kHz" : "10 kHz") : "20 kHz"}</span>
      </figcaption>
    </figure>
  )
})
