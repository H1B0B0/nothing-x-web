import { useState } from "react"
import type { History } from "../device/cmf/history"
import {
  availableMetrics,
  metrics,
  trend,
  daysCsv,
  sessionsCsv,
  type Metric,
} from "../device/cmf/reports"
import { Select } from "./Controls"

const note = "text-xs leading-relaxed text-soft"
const dayLabel = (date: string) => date.slice(8) + "/" + date.slice(5, 7)
const round = (n: number) => n.toLocaleString("fr-FR", { maximumFractionDigits: 1 })

function Chart({ rows }: { rows: History["rows"] }) {
  const keys = availableMetrics(rows)
  const [selected, setSelected] = useState<Metric>()
  const [span, setSpan] = useState<7 | 30>(7)
  const key = selected && keys.includes(selected) ? selected : keys[0]
  if (!key) return null
  const series = trend(rows, key, span)
  if (!series) return null
  const { points, count, mean, peak } = series
  const unit = metrics[key][1]
  const width = 300 / span
  return (
    <section aria-label="Tendances" className="space-y-3 tabular-nums">
      <div className="row gap-2">
        <h4 className="font-medium">Tendances</h4>
        <div role="group" aria-label="Période" className="flex gap-1">
          {([7, 30] as const).map((days) => (
            <button
              key={days}
              className="rounded-full bg-tile px-3 py-2 text-xs aria-pressed:bg-ink aria-pressed:text-page"
              aria-pressed={span === days}
              onClick={() => setSpan(days)}
            >
              {days} jours
            </button>
          ))}
        </div>
      </div>
      <Select
        aria-label="Mesure de tendance"
        value={key}
        onChange={(event) => setSelected(event.currentTarget.value as Metric)}
      >
        {keys.map((k) => (
          <option key={k} value={k}>
            {metrics[k][0]}
          </option>
        ))}
      </Select>
      <div className="rounded-2xl bg-tile p-4">
        <p className={note}>
          Moyenne des jours renseignés · {count}/{span}
        </p>
        <p className="text-xl">
          {round(mean)} {unit}
        </p>
        <svg aria-hidden="true" viewBox="0 0 300 78" className="my-2 w-full">
          {points.map(({ date, value }, i) => {
            const height = value === undefined ? 2 : Math.max(3, (74 * value) / (peak || 1))
            return (
              <rect
                key={date}
                x={i * width + 1}
                y={76 - height}
                width={width - 2}
                height={height}
                rx={2}
                className={
                  value === undefined ? "fill-soft/40" : i === span - 1 ? "fill-accent" : "fill-ink"
                }
              />
            )
          })}
        </svg>
        <p className={"row " + note}>
          <span>{dayLabel(points[0].date)}</span>
          <span>{dayLabel(points[span - 1].date)}</span>
        </p>
        <details className="mt-2">
          <summary className="cursor-pointer">Détail par jour</summary>
          <p className={note}>
            La période se termine au dernier relevé. Les tirets gris indiquent les jours sans mesure.
          </p>
          <dl>
            {points.map((p) => (
              <div key={p.date} className="row py-1 text-xs">
                <dt>{dayLabel(p.date)}</dt>
                <dd>{p.value === undefined ? "Sans mesure" : round(p.value) + " " + unit}</dd>
              </div>
            ))}
          </dl>
        </details>
      </div>
    </section>
  )
}

function download(name: string, csv: () => string) {
  if (!confirm("Ce fichier contient des données de santé privées. Le télécharger sur cet appareil ?"))
    return
  const link = document.createElement("a")
  link.href = URL.createObjectURL(new Blob([csv()], { type: "text/csv;charset=utf-8" }))
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}
export function Trends({ rows, workouts }: Pick<History, "rows" | "workouts">) {
  if (!workouts.length && !rows.length)
    return <p className={note}>Aucun relevé quotidien ou sportif compatible.</p>
  return (
    <div className="space-y-3">
      {rows.length > 1 && <Chart rows={rows} />}
      <details>
        <summary className="cursor-pointer">Exporter les données en CSV</summary>
        <p className={"py-2 " + note}>
          Toutes les journées en date locale et les séances en heure UTC. Les coordonnées GPS sont
          exclues.
        </p>
        <div className="flex flex-wrap gap-2">
          {rows.length > 0 && (
            <button
              className="pill bg-tile"
              onClick={() => download("CMF-jours.csv", () => daysCsv(rows))}
            >
              Journées · {rows.length}
            </button>
          )}
          {workouts.length > 0 && (
            <button
              className="pill bg-tile"
              onClick={() => download("CMF-seances.csv", () => sessionsCsv(workouts))}
            >
              Séances · {workouts.length}
            </button>
          )}
        </div>
      </details>
    </div>
  )
}
