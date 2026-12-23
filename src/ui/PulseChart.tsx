import { useState } from "react"

export type PulseSample = { time: number; bpm: number }

const clock = (time: number, live: boolean) =>
  new Date(time * 1000).toLocaleTimeString("fr-FR", {
    hour: "2-digit",
    minute: "2-digit",
    second: live ? "2-digit" : undefined,
  })

// Plot actual sample times. A discontinuity must stay visible even when
// the watch batches old data with the latest readings.
export function PulseChart({ samples, live = false }: { samples: PulseSample[]; live?: boolean }) {
  const [picked, setPicked] = useState<number>()
  if (samples.length < 2) return null
  const first = samples[0]
  const last = samples[samples.length - 1]
  const span = last.time - first.time
  if (span <= 0) return null
  const min = samples.reduce((x, s) => Math.min(x, s.bpm), first.bpm)
  const max = samples.reduce((x, s) => Math.max(x, s.bpm), first.bpm)
  const range = Math.max(20, max - min)
  const x = (s: PulseSample) => 6 + (288 * (s.time - first.time)) / span
  const y = (s: PulseSample) => 44 - (62 * (s.bpm - (min + max) / 2)) / range
  const selected = (picked !== undefined && samples[picked]) || last
  const parts: string[] = []
  let previous: PulseSample | undefined
  for (const sample of samples) {
    // Limit the path on very dense days while retaining every sample for inspection.
    const gap = !previous || sample.time - previous.time > (live ? 10 : 30 * 60)
    if (!gap && previous && x(sample) - x(previous) < 0.6 && sample !== last) continue
    const point = x(sample).toFixed(1) + " " + y(sample).toFixed(1)
    parts.push(gap ? "M" + point + "h0.1" : "L" + point)
    previous = sample
  }
  return (
    <div className="space-y-1 py-1 text-xs tabular-nums text-soft">
      <svg
        viewBox="0 0 300 88"
        className="w-full"
        role="img"
        aria-label={`Fréquence cardiaque, ${samples.length} mesures de ${min} à ${max} battements par minute`}
      >
        {[13, 44, 75].map((y) => (
          <path key={y} d={`M6 ${y}h288`} stroke="currentColor" opacity=".35" strokeDasharray="1 5" />
        ))}
        <path
          d={parts.join("")}
          className="stroke-accent"
          fill="none"
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path d={`M${x(selected)} 7V81`} stroke="currentColor" opacity=".5" strokeDasharray="2 3" />
        <circle
          cx={x(selected)}
          cy={y(selected)}
          r="5"
          className="fill-accent stroke-ink"
          strokeWidth="2"
        />
      </svg>
      <div className="row">
        <span>{clock(first.time, live)}</span>
        <span>{clock(last.time, live)}</span>
      </div>
      {live ? (
        <div className="row pt-2">
          <span>Min {min}</span>
          <span>Max {max}</span>
        </div>
      ) : (
        <div className="pt-1">
          <div className="row font-medium text-ink">
            <span>{clock(selected.time, true)}</span>
            <span>{selected.bpm} batt./min</span>
          </div>
          <input
            type="range"
            className="block h-9 w-full cursor-pointer accent-accent"
            aria-label="Explorer les relevés cardiaques"
            aria-valuetext={`${clock(selected.time, true)}, ${selected.bpm} battements par minute`}
            min={0}
            max={samples.length - 1}
            value={picked ?? samples.length - 1}
            onChange={(e) => setPicked(Number(e.target.value))}
          />
        </div>
      )}
    </div>
  )
}
