import { useState } from "react"
import { HeartPulse } from "lucide-react"
import type { WatchModel } from "../device/watchModels"
import { Trends } from "./CmfTrends"
import type { Run } from "./CmfPanel"
import type { Session } from "../device/cmf/session"
import { gpx } from "../device/cmf/workouts"
import { recordNames } from "../device/watchData"
import { pulseMinutes } from "../device/cmf/measurements"
import { sportNames } from "../device/cmf/sports"

type Result = Awaited<ReturnType<Session["history"]>>
const primary = "pill bg-ink text-page w-full"
const action = "pill bg-tile"
const note = "text-xs leading-relaxed text-soft"
const group = "space-y-3 border-t border-soft/15 pt-4"
export { sportNames }
const clock = (time: number) =>
  new Date(time * 1000).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })
const pace = (seconds: number) =>
  Math.floor(seconds / 60) + " min " + String(seconds % 60).padStart(2, "0") + " s/km"
type Pulse = NonNullable<Result["latestPulse"]>

function PulseReading({ sample, workout = false }: { sample: Pulse; workout?: boolean }) {
  const date = new Date(sample.time * 1000)
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-tile p-4 tabular-nums">
      <HeartPulse size={26} className="shrink-0 text-accent" aria-hidden="true" />
      <div>
        <p className={note}>{workout ? "Pouls en séance" : "Dernier pouls de l’historique"}</p>
        <p className="text-2xl font-medium">{sample.bpm} bpm</p>
        <p className={note}>
          {workout ? "Reçu le " : "Mesuré le "}
          <time dateTime={date.toISOString()}>
            {date.toLocaleString("fr-FR", { dateStyle: "medium", timeStyle: "medium" })}
          </time>
        </p>
      </div>
    </div>
  )
}

function WorkoutPulse({ run }: { run: Run }) {
  const [sample, setSample] = useState<Pulse | null>()
  return (
    <details className="space-y-2">
      <summary className="cursor-pointer py-2">Pouls en séance · Expérimental</summary>
      <p className={note}>
        À utiliser pendant une séance déjà liée au téléphone. Chaque appui demande une seule lecture à la
        montre, sans démarrer d’exercice.
      </p>
      <button
        className={action}
        onClick={() =>
          run(async (session) => {
            setSample(undefined)
            const bpm = await session.workoutPulse()
            // A078 has no timestamp. Show when the reply arrived.
            setSample(bpm ? { bpm, time: Date.now() / 1000 } : null)
            return bpm ? "Pouls reçu de la montre." : "Pouls indisponible."
          })
        }
      >
        Lire le pouls de la séance
      </button>
      <div aria-live="polite">
        {sample && <PulseReading sample={sample} workout />}
        {sample === null && <p className={note}>Pas encore de mesure. Réessayez dans un instant.</p>}
      </div>
    </details>
  )
}

function ActiveScore({ run }: { run: Run }) {
  const [reading, setReading] = useState<Awaited<ReturnType<Session["vitality"]>>>()
  return (
    <div className="space-y-2">
      <button
        className={action}
        onClick={() =>
          run(async (session) => {
            setReading(undefined)
            setReading(await session.vitality())
            return "Score reçu de la montre."
          })
        }
      >
        Lire le score d’activité
      </button>
      {reading && (
        <div className="rounded-2xl bg-tile p-4 tabular-nums">
          <p className={note}>
            {new Date(reading.time * 1000).toLocaleDateString("fr-FR", { dateStyle: "long" })}
          </p>
          <p className="mt-1 mb-2 text-2xl font-medium">{Math.round(reading.score)} points</p>
          {reading.levels?.map((row, i) => (
            <div className="row gap-1 text-xs" key={i}>
              <span>{["Faible", "Modérée", "Élevée"][i]}</span>
              <span>
                {Math.round(row.points)} pts · {row.minutes} min
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
function Sleep({ day }: { day: Result["rows"][number] }) {
  if (!day.sleep?.length || !day.sleepSeconds) return null
  return (
    <details>
      <summary className="cursor-pointer">Sommeil · {Math.round(day.sleepSeconds / 60)} min</summary>
      {day.sleep
        .slice()
        .sort((a, b) => a.start - b.start)
        .map((r) => {
          const total = r.totals.reduce((a, b) => a + b, 0)
          return (
            <div key={r.start} className="space-y-1 py-2 text-xs">
              <p>
                {clock(r.start)} – {clock(r.end)}
              </p>
              <div aria-hidden className="my-2 flex h-2 overflow-hidden rounded-full">
                {r.totals.map((v, i) => (
                  <span
                    key={i}
                    style={{ width: (100 * v) / total + "%" }}
                    className={["bg-indigo-500", "bg-blue-300", "bg-rose-300", "bg-amber-300"][i]}
                  />
                ))}
              </div>
              {r.totals.map((v, i) => (
                <p key={i} className="row">
                  <span>{["Profond", "Léger", "Paradoxal", "Éveil"][i]}</span>
                  <span>
                    {Math.floor(v / 60)} min {v % 60} s
                  </span>
                </p>
              ))}
            </div>
          )
        })}
    </details>
  )
}
function Week({ sessions }: { sessions: Result["workouts"] }) {
  const cutoff = new Date()
  cutoff.setHours(0, 0, 0, 0)
  cutoff.setDate(cutoff.getDate() - 6)
  const recent = sessions.filter((w) => w.start * 1000 >= +cutoff && w.end * 1000 <= Date.now())
  const loaded = recent.filter((w) => w.extra)
  if (!recent.length) return null
  return (
    <div className="rounded-2xl bg-tile p-4 tabular-nums">
      <p className={note}>Séances reçues · 7 derniers jours</p>
      <p>
        {recent.length} séance{recent.length > 1 ? "s" : ""} ·{" "}
        {Math.round(recent.reduce((sum, w) => sum + w.duration, 0) / 60)} min
      </p>
      {loaded.length > 0 && (
        <p>
          Charge cumulée · {loaded.reduce((sum, w) => sum + w.extra!.load, 0)} ({loaded.length}/
          {recent.length})
        </p>
      )}
    </div>
  )
}
function Monitoring({ run }: { run: Run }) {
  const [pulse, setPulse] = useState<Awaited<ReturnType<Session["pulseSetting"]>>>()
  const [sleep, setSleep] = useState<boolean>()
  return (
    <>
      <button
        className={action}
        onClick={() =>
          run(async (session) => {
            setPulse(undefined)
            setPulse(await session.pulseSetting())
            return "Intervalle reçu de la montre."
          })
        }
      >
        Lire l’intervalle de mesure du pouls
      </button>
      {pulse && (
        <div className="space-y-2">
          <p>Intervalle configuré · {pulse.minutes} min</p>
          <p className={note}>
            Le suivi cardiaque peut être désactivé. Un intervalle plus court réduit l’autonomie.
          </p>
          {pulse.editable ? (
            <div className="grid grid-cols-4 gap-1" role="group" aria-label="Intervalle du pouls">
              {pulseMinutes.map((minutes) => (
                <button
                  key={minutes}
                  className="rounded-full bg-tile px-1 py-3 text-xs aria-pressed:bg-ink aria-pressed:text-page"
                  aria-pressed={minutes === pulse.minutes}
                  disabled={minutes === pulse.minutes}
                  onClick={() => {
                    if (!confirm("Régler l’intervalle de mesure du pouls sur " + minutes + " min ?"))
                      return
                    run(async (session) => {
                      setPulse(undefined)
                      setPulse(await session.updateHeartInterval(pulse.minutes, minutes))
                      return "Nouvel intervalle vérifié sur la montre."
                    })
                  }}
                >
                  {minutes} min
                </button>
              ))}
            </div>
          ) : (
            <p className={note}>Format en lecture seule sur cette montre.</p>
          )}
        </div>
      )}
      <button
        className={action}
        onClick={() =>
          run(async (session) => {
            setSleep(undefined)
            setSleep(await session.advancedSleep())
            return "Suivi du sommeil reçu de la montre."
          })
        }
      >
        Lire le suivi avancé du sommeil
      </button>
      {sleep !== undefined && (
        <div className="space-y-2">
          <p>{sleep ? "Suivi avancé activé" : "Suivi avancé désactivé"}</p>
          <button
            className={action}
            onClick={() => {
              if (
                !confirm(
                  sleep
                    ? "Désactiver le suivi avancé du sommeil ?"
                    : "Activer le suivi avancé du sommeil ? Ce mode peut réduire l’autonomie.",
                )
              )
                return
              run(async (session) => {
                setSleep(undefined)
                setSleep(await session.updateAdvancedSleep(sleep, !sleep))
                return "Suivi du sommeil vérifié sur la montre."
              })
            }}
          >
            {sleep ? "Désactiver" : "Activer"} le suivi avancé
          </button>
        </div>
      )}
    </>
  )
}
export function Measurements({ run, id }: { run: Run; id: WatchModel["id"] }) {
  const [routes, setRoutes] = useState(false)
  const [result, setResult] = useState<Result>()
  const [count, setCount] = useState(0)
  return (
    <section className={group}>
      <h3>Activité et santé</h3>
      <p className={note}>
        Lisez l’historique pour voir la dernière mesure de pouls disponible. Le transfert peut modifier
        ce qui reste à synchroniser avec une autre application. Gardez cette fenêtre visible. Les
        résultats disparaissent à la fermeture de la session.
      </p>
      {id !== "D395" && <ActiveScore run={run} />}
      {id === "D398" && <WorkoutPulse run={run} />}
      {id === "D399" && <Monitoring run={run} />}
      <label className="flex items-start gap-2">
        <input
          className="size-5 shrink-0"
          type="checkbox"
          checked={routes}
          onChange={(e) => {
            const include = e.currentTarget.checked
            setRoutes(include)
            // A transfer can consume records on the watch. Revoking GPS
            // drops only the coordinates, even if permission returns later.
            if (!include && result)
              setResult({
                ...result,
                workouts: result.workouts.map((workout) => ({ ...workout, points: [] })),
              })
          }}
        />{" "}
        Inclure les tracés GPS au prochain transfert pour un export GPX local
      </label>
      {result?.workouts.some((workout) => workout.points.length > 0) && (
        <p className={note}>Décochez pour effacer les tracés reçus et garder les autres relevés.</p>
      )}
      <button
        className={primary}
        onClick={() => {
          if (confirm("Lire mes données de santé dans cette fenêtre ?"))
            run(async (s) => {
              setCount(0)
              setResult(undefined)
              const data = await s.history(setCount, routes)
              setResult(data)
              return (
                "Transfert terminé · " + data.count + " relevés · " + data.skipped + " éléments ignorés"
              )
            })
        }}
      >
        Lire mon historique
      </button>
      {!result && count > 0 && <p>{count} relevés reçus…</p>}
      {result &&
        (result.latestPulse ? (
          <PulseReading sample={result.latestPulse} />
        ) : (
          <p className={note}>Aucune mesure de pouls hors séance dans les données reçues.</p>
        ))}
      {result && (
        <div className="max-h-80 space-y-3 overflow-auto">
          <p className={note}>
            Relevés disponibles par jour local. Moyennes indicatives. Certains formats peuvent manquer.
          </p>
          {result.coachEntries !== undefined && (
            <p>
              Programme du coach · {result.coachEntries} élément{result.coachEntries === 1 ? "" : "s"}{" "}
              sur la montre
            </p>
          )}
          <Trends rows={result.rows} workouts={result.workouts} />
          <Week sessions={result.workouts} />
          {result.workouts.map((w) => (
            <details key={w.start} className="space-y-2 rounded-2xl bg-tile p-4 tabular-nums">
              <summary className="cursor-pointer">
                {sportNames[w.sport] ?? "Sport " + w.sport} · {Math.floor(w.duration / 60)} min{" "}
                {w.duration % 60} s
              </summary>
              <p>{new Date(w.start * 1000).toLocaleString("fr-FR")}</p>
              <p>
                {w.kcal} kcal{w.bpm > 0 && " · " + w.bpm + " bpm"}
              </p>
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
              {w.points.length >= 2 && (
                <button
                  className={action}
                  onClick={() => {
                    if (
                      !confirm(
                        "Ce fichier contient les lieux et heures de la séance. Le télécharger sur cet appareil ?",
                      )
                    )
                      return
                    const a = document.createElement("a")
                    a.href = URL.createObjectURL(
                      new Blob([gpx(w.points)], { type: "application/gpx+xml" }),
                    )
                    a.download = "CMF-" + w.start + ".gpx"
                    a.click()
                    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
                  }}
                >
                  Exporter le GPX · {w.points.length} points
                </button>
              )}
              {w.extra && (
                <>
                  <p>Charge d’entraînement · {w.extra.load}</p>
                  {w.extra.score !== undefined && <p>Score d’activité · {Math.round(w.extra.score)}</p>}
                  <p>
                    Effet aérobie · {w.extra.aerobic} · Anaérobie · {w.extra.anaerobic}
                  </p>
                  <p>Récupération estimée · {w.extra.recovery} min</p>
                  <p className={note}>Temps par zone cardiaque, de 1 à 5</p>
                  <div className="grid grid-cols-5 gap-1">
                    {w.extra.zones.map((v, i) => (
                      <span key={i}>{v} min</span>
                    ))}
                  </div>
                </>
              )}
            </details>
          ))}
          {result.rows.map((day) => (
            <div className="space-y-1 rounded-2xl bg-tile p-4 tabular-nums" key={day.date}>
              <strong>
                {new Date(day.date + "T12:00").toLocaleDateString("fr-FR", { dateStyle: "long" })}
              </strong>
              {day.activityTime !== undefined && (
                <>
                  <p className={note}>Dernier relevé à {clock(day.activityTime)}</p>
                  <p>
                    {day.steps} pas{day.metres !== undefined && " · " + day.metres + " m"}
                  </p>
                  {day.kcal !== undefined && (
                    <p>
                      {day.kcal.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} kcal actives
                      {day.total !== undefined && " · " + day.total + " kcal au total"}
                    </p>
                  )}
                  {day.standing !== undefined && <p>Compteur debout · {day.standing}</p>}
                </>
              )}
              <Sleep day={day} />
              {Object.entries(day.metrics).map(([key, v]) => (
                <p key={key}>
                  {recordNames[key as keyof typeof recordNames]} · {Math.round(v.sum / v.count)}
                  {key === "oxygen" ? " %" : key === "stress" ? "" : " bpm"}
                  {v.count > 1 && (
                    <span className={"block " + note}>
                      Min {v.min} · Max {v.max} · {v.count} relevés
                    </span>
                  )}
                  {key === "stress" && id === "D399" && (
                    <span className={"block " + note}>
                      Format compatible à huit octets · Lecture expérimentale
                    </span>
                  )}
                  {key === "rest" && id === "D399" && (
                    <span className={"block " + note}>Valeur à la synchronisation</span>
                  )}
                </p>
              ))}
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
