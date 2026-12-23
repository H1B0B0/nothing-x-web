import { useState } from "react"
import {
  Activity,
  ChevronLeft,
  ChevronRight,
  Droplet,
  Footprints,
  Heart,
  HeartPulse,
  Moon,
} from "lucide-react"
import type { History } from "../device/cmf/history"
import type { WatchModel } from "../device/watchModels"
import { recordNames } from "../device/watchData"
import { Select } from "./Controls"
import { PulseChart } from "./PulseChart"
import { SleepTimeline } from "./SleepTimeline"
import { WorkoutCard } from "./CmfWorkoutCard"

type Day = History["rows"][number]
type Model = WatchModel["id"]
const note = "text-xs leading-relaxed text-soft"
const card = "space-y-2 rounded-3xl bg-tile p-4"
const clock = (time: number) => new Date(time * 1000).toLocaleTimeString("fr-FR", { timeStyle: "short" })
const fullDate = new Intl.DateTimeFormat("fr-FR", { dateStyle: "full" })
const shortDate = new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium" })
const indicators = {
  hr: [HeartPulse, " bpm", "text-accent"],
  rest: [Heart, " bpm", "text-pink-500"],
  oxygen: [Droplet, " %", "text-sky-500"],
  stress: [Activity, "", "text-orange-500"],
} as const

function Measures({ day, id }: { day: Day; id: Model }) {
  return (
    <>
      {day.activityTime !== undefined && (
        <div className={card}>
          <div className="row flex-wrap">
            <span className="flex items-center gap-2 text-2xl font-medium tracking-tight">
              <Footprints className="text-emerald-500" size={22} aria-hidden />
              {day.steps} pas
            </span>
            <span className={note}>À {clock(day.activityTime)}</span>
          </div>
          {day.metres !== undefined && <p>{day.metres.toLocaleString("fr-FR")} m parcourus</p>}
          {day.kcal !== undefined && (
            <p>
              {day.kcal.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} kcal actives
              {day.total !== undefined && " · " + day.total + " kcal au total"}
            </p>
          )}
          {day.standing !== undefined && <p className={note}>Compteur debout · {day.standing}</p>}
        </div>
      )}
      {(Object.keys(indicators) as (keyof typeof indicators)[]).map((key) => {
        const sample = day.metrics[key]
        if (!sample) return null
        const { min, max, sum, count } = sample
        const mean = sum / count
        const [Icon, unit, color] = indicators[key]
        return (
          <div className={card} key={key}>
            <p className="flex items-center gap-2 font-medium">
              <Icon size={19} className={"shrink-0 " + color} aria-hidden />
              {recordNames[key]} · {Math.round(mean)}
              {unit}
            </p>
            {key === "hr" && day.pulse && day.pulse.length > 1 && (
              <PulseChart key={day.date} samples={day.pulse} />
            )}
            {count > 1 ? (
              <>
                <p className={note}>Moyenne de {count} relevés</p>
                {key !== "hr" && max > min && (
                  <div className="px-1 pt-1.5" aria-hidden>
                    <div className={"relative h-1 rounded-full bg-ink/15 " + color}>
                      <div
                        className="absolute top-1/2 size-3 -translate-1/2 rounded-full bg-current ring-2 ring-tile"
                        style={{ left: ((mean - min) / (max - min)) * 100 + "%" }}
                      />
                    </div>
                  </div>
                )}
                <p className={"row " + note}>
                  <span>Min {min}</span>
                  <span>Max {max}</span>
                </p>
              </>
            ) : (
              <p className={note}>Un seul relevé</p>
            )}
            {key === "stress" && id === "D399" && <p className={note}>Lecture expérimentale</p>}
            {key === "rest" && id === "D399" && <p className={note}>Valeur à la synchronisation</p>}
          </div>
        )
      })}
    </>
  )
}

function Sleep({ day }: { day: Day }) {
  const [index, select] = useState(0)
  if (!day.sleep?.length) return null
  const sessions = day.sleep.slice().sort((a, b) => a.start - b.start)
  const session = sessions[index] ?? sessions[0]
  return (
    <div className="space-y-3 rounded-3xl bg-page p-4">
      <h5 className="flex items-center gap-2 font-medium">
        <Moon size={18} className="text-indigo-400" aria-hidden /> Sommeil
      </h5>
      {sessions.length > 1 && (
        <>
          <p className={note}>
            {Math.round((day.sleepSeconds ?? 0) / 60)} min sur {sessions.length} périodes
          </p>
          <Select
            aria-label="Période de sommeil"
            value={index}
            onChange={(e) => select(Number(e.target.value))}
          >
            {sessions.map(({ start, end }, i) => (
              <option value={i} key={start}>
                {clock(start)} – {clock(end)}
              </option>
            ))}
          </Select>
        </>
      )}
      <SleepTimeline session={session} key={session.start} />
    </div>
  )
}

// Use the same local calendar as the CMF day summaries, including workout-only dates.
function localDate(seconds: number) {
  const date = new Date(seconds * 1000)
  return new Date(+date - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
}

export function DaySummary({ rows, workouts, id }: Pick<History, "rows" | "workouts"> & { id: Model }) {
  const [selected, select] = useState<string>()
  const dates = [...new Set([...rows.map((d) => d.date), ...workouts.map((w) => localDate(w.start))])]
    .sort()
    .reverse()
  if (!dates.length) return null
  const index = selected ? Math.max(0, dates.indexOf(selected)) : 0
  const date = dates[index]
  const day = rows.find((row) => row.date === date)
  const sessions = workouts.filter((w) => localDate(w.start) === date)
  const label = fullDate.format(new Date(date + "T12:00"))
  return (
    <section className="space-y-3 tabular-nums" aria-label="Bilan quotidien">
      <h4 className="text-lg font-medium tracking-tight">Bilan de la journée</h4>
      {dates.length > 1 && (
        <div className="flex items-center gap-1">
          <button
            aria-label="Jour précédent avec des mesures"
            className="round shrink-0 bg-tile"
            disabled={index === dates.length - 1}
            onClick={() => select(dates[index + 1])}
          >
            <ChevronLeft size={18} />
          </button>
          <Select
            aria-label="Jour du bilan"
            value={date}
            onChange={(e) => select(e.currentTarget.value)}
          >
            {dates.map((d) => (
              <option value={d} key={d}>
                {shortDate.format(new Date(d + "T12:00"))}
              </option>
            ))}
          </Select>
          <button
            aria-label="Jour suivant avec des mesures"
            className="round shrink-0 bg-tile"
            disabled={!index}
            onClick={() => select(dates[index - 1])}
          >
            <ChevronRight size={18} />
          </button>
        </div>
      )}
      <p className={dates.length > 1 ? "sr-only" : note} aria-live="polite">
        <time dateTime={date}>{label}</time>
      </p>
      {day && <Measures day={day} id={id} />}
      {day && <Sleep day={day} key={date} />}
      {sessions.length > 0 && <h5 className="font-medium">Séances du jour · {sessions.length}</h5>}
      {sessions.map((workout) => (
        <WorkoutCard key={workout.start} workout={workout} />
      ))}
    </section>
  )
}
