import { useMemo, useState } from "react"
import { ChevronDown, Timer } from "lucide-react"
import type { History } from "../device/cmf/history"
import { sportNames } from "../device/cmf/sports"
import { gpx } from "../device/cmf/workouts"
import { summarize } from "../device/workout"

type Workout = History["workouts"][number]
const note = "text-xs leading-relaxed text-soft"
const clock = (seconds: number) =>
  new Date(seconds * 1000).toLocaleTimeString("fr-FR", { timeStyle: "short" })
const pace = (seconds: number) =>
  Math.floor(seconds / 60) + " min " + String(seconds % 60).padStart(2, "0") + " s/km"

function routePath(points: Workout["points"]) {
  // Keep the same recording breaks as GPX. Never draw a line over a missing section.
  const segments: Workout["points"][] = []
  points.forEach((point, i) => {
    if (!i || point.time - points[i - 1].time > 60) segments.push([])
    segments[segments.length - 1].push({ ...point, time: point.time * 1000 })
  })
  try {
    return summarize(segments.filter((segment) => segment.length >= 2)).route
  } catch {
    return undefined
  }
}

function Route({ workout }: { workout: Workout }) {
  const path = useMemo(() => routePath(workout.points), [workout.points])
  return (
    <div className="space-y-2 border-t border-soft/15 pt-3">
      {path ? (
        <svg
          viewBox="0 0 300 160"
          role="img"
          aria-label="Tracé de la séance"
          className="w-full rounded-2xl bg-page"
        >
          <path
            d={path}
            fill="none"
            stroke="currentColor"
            strokeWidth={3}
            strokeLinejoin="round"
            strokeLinecap="round"
            className="text-accent"
          />
        </svg>
      ) : (
        <p className={note}>Le tracé ne peut pas être affiché ici.</p>
      )}
      <button
        className="pill bg-page"
        onClick={() => {
          if (
            !confirm(
              "Ce fichier contient les lieux et heures de la séance. Le télécharger sur cet appareil ?",
            )
          )
            return
          const a = document.createElement("a")
          a.href = URL.createObjectURL(new Blob([gpx(workout.points)], { type: "application/gpx+xml" }))
          a.download = "CMF-" + workout.start + ".gpx"
          a.click()
          setTimeout(() => URL.revokeObjectURL(a.href), 1000)
        }}
      >
        Exporter le GPX · {workout.points.length} points
      </button>
    </div>
  )
}

export function WorkoutCard({ workout: w }: { workout: Workout }) {
  const [open, toggle] = useState(false)
  const longestZone = Math.max(1, ...(w.extra?.zones ?? []))
  return (
    <details
      className="group space-y-3 rounded-3xl bg-tile px-4 py-3"
      onToggle={(e) => toggle(e.currentTarget.open)}
    >
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 [&::-webkit-details-marker]:hidden">
        <Timer size={20} className="shrink-0 text-soft" aria-hidden />
        <span className="flex-1 font-medium">
          {sportNames[w.sport] ?? "Sport " + w.sport} · {Math.floor(w.duration / 60)} min{" "}
          {w.duration % 60} s
          <span className={"block " + note}>
            {clock(w.start)} – {clock(w.end)}
          </span>
        </span>
        <ChevronDown
          size={18}
          className="shrink-0 transition-transform group-open:rotate-180"
          aria-hidden
        />
      </summary>
      {open && (
        <div className="space-y-2">
          {w.kcal === undefined && !w.pulse && w.points.length < 2 && (
            <p className={note}>Seuls le sport, les horaires et la durée sont disponibles.</p>
          )}
          {w.kcal !== undefined && (
            <p>
              {w.kcal} kcal{(w.bpm ?? 0) > 0 && " · " + w.bpm + " bpm"}
            </p>
          )}
          {w.pulse && (
            <p>
              Pouls · {w.pulse.min}–{w.pulse.max} bpm · {w.pulse.count} relevés
            </p>
          )}
          {w.metres !== undefined && (
            <p>
              {w.steps !== undefined && w.steps + " pas · "}
              {w.metres} m
            </p>
          )}
          {w.averagePace !== undefined && <p>Allure moyenne · {pace(w.averagePace)}</p>}
          {w.running && (
            <>
              <p>
                Allure moyenne · {pace(w.running.pace)} · Meilleure · {pace(w.running.bestPace)}
              </p>
              <p>
                {w.running.cadence} pas/min · Foulée {w.running.stride} cm
              </p>
            </>
          )}
          {w.extra && (
            <>
              <p>Charge d’entraînement · {w.extra.load}</p>
              {w.extra.score !== undefined && <p>Score d’activité · {Math.round(w.extra.score)}</p>}
              <p>
                Effet aérobie · {w.extra.aerobic} · Anaérobie · {w.extra.anaerobic}
              </p>
              <p>Récupération estimée · {w.extra.recovery} min</p>
              {w.extra.zones.some(Boolean) && (
                <div className="space-y-2 py-2">
                  <p className={note}>Temps par zone cardiaque</p>
                  {w.extra.zones.map((minutes, i) => (
                    <div className="row text-xs" key={i}>
                      <span>Zone {i + 1}</span>
                      <span aria-hidden className="h-1.5 flex-1 overflow-hidden rounded-full bg-ink/15">
                        <span
                          className="block h-full rounded-full bg-accent"
                          style={{ width: (100 * minutes) / longestZone + "%" }}
                        />
                      </span>
                      <span>{minutes} min</span>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
          {w.points.length >= 2 && <Route workout={w} />}
        </div>
      )}
    </details>
  )
}
