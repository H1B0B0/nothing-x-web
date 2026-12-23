import { useState } from "react"
import { ChevronLeft, ChevronRight } from "lucide-react"
import type { SleepSession } from "../device/watchData"

const labels = ["Profond", "Léger", "Paradoxal", "Éveil"]
const colors = ["text-indigo-500", "text-sky-400", "text-pink-400", "text-orange-400"]
const clock = (time: number, precision: "short" | "medium" = "short") =>
  new Date(time * 1000).toLocaleTimeString("fr-FR", { timeStyle: precision })
function duration(seconds: number) {
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor(seconds / 60) % 60
  const rest = seconds % 60
  return (
    [hours && hours + " h", minutes && minutes + " min", rest && rest + " s"]
      .filter(Boolean)
      .join(" ") || "0 min"
  )
}

const pageSize = 5
function PhaseList({ phases }: { phases: NonNullable<SleepSession["phases"]> }) {
  const [offset, setOffset] = useState(0)
  const visible = phases.slice(offset, offset + pageSize)
  return (
    <details className="border-t border-soft/15 pt-2">
      <summary className="cursor-pointer py-1">Détail des phases ({phases.length})</summary>
      <ol className="divide-y divide-soft/15" start={offset + 1}>
        {visible.map(({ stage, start, seconds }) => (
          <li key={start} className="flex flex-wrap justify-between gap-1 py-2">
            <span>{labels[stage - 1]}</span>
            <span className="text-soft">
              {clock(start, "medium")} – {clock(start + seconds, "medium")}
            </span>
          </li>
        ))}
      </ol>
      {phases.length > pageSize && (
        <div className="row">
          <button
            type="button"
            className="round disabled:opacity-30"
            aria-label="Phases précédentes"
            disabled={!offset}
            onClick={() => setOffset(offset - pageSize)}
          >
            <ChevronLeft size={18} />
          </button>
          <span aria-live="polite">
            {offset + 1}–{offset + visible.length} sur {phases.length}
          </span>
          <button
            type="button"
            className="round disabled:opacity-30"
            aria-label="Phases suivantes"
            disabled={offset + pageSize >= phases.length}
            onClick={() => setOffset(offset + pageSize)}
          >
            <ChevronRight size={18} />
          </button>
        </div>
      )}
    </details>
  )
}

export function SleepTimeline({ session }: { session: SleepSession }) {
  const { start, end, phases, totals } = session
  const span = end - start
  const asleep = totals[0] + totals[1] + totals[2]
  const missing = span - asleep - totals[3]
  // One path per row. The time axis covers the entire session, including gaps.
  const paths = ["", "", "", ""]
  for (const phase of phases ?? [])
    paths[phase.stage - 1] += `M${phase.start - start} ${90 - phase.stage * 20}h${phase.seconds}`
  return (
    <figure className="min-w-0 space-y-3 text-xs tabular-nums">
      <figcaption className="space-y-1">
        <p className="text-soft">
          Sommeil total · {new Date(end * 1000).toLocaleDateString("fr-FR", { dateStyle: "medium" })}
        </p>
        <p className="text-xl font-medium">{duration(asleep)}</p>
      </figcaption>
      {phases ? (
        <div>
          <svg
            role="img"
            aria-label={`Phases du sommeil de ${clock(start)} à ${clock(end)}`}
            viewBox={`0 0 ${span} 80`}
            preserveAspectRatio="none"
            className="h-24 w-full overflow-hidden rounded-xl"
            stroke="currentColor"
          >
            {paths.map((path, i) => (
              <g key={labels[i]}>
                <path d={`M0 ${70 - i * 20}h${span}`} strokeWidth={16} className="text-soft/10" />
                {path && <path d={path} strokeWidth={14} className={colors[i]} />}
              </g>
            ))}
          </svg>
          <div className="row mt-1 text-soft">
            <span>{clock(start)}</span>
            <span>{clock(end)}</span>
          </div>
        </div>
      ) : (
        <p className="text-soft">Détail trop volumineux. Seules les durées sont disponibles.</p>
      )}
      <dl className="space-y-1.5">
        {[3, 2, 1, 0].map((i) => (
          <div key={i} className="row flex-wrap gap-1">
            <dt className="flex items-center gap-2">
              <span className={`size-2 rounded-full bg-current ${colors[i]}`} aria-hidden />
              {labels[i]}
            </dt>
            <dd>{duration(totals[i])}</dd>
          </div>
        ))}
        {missing > 0 && (
          <div className="row flex-wrap gap-1 text-soft">
            <dt>Sans mesure</dt>
            <dd>{duration(missing)}</dd>
          </div>
        )}
      </dl>
      {phases && <PhaseList phases={phases} />}
    </figure>
  )
}
