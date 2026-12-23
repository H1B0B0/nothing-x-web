import { useTransferWakeLock } from "./useTransferWakeLock"
import { CmfPulse } from "./CmfPulse"
import { createPortal } from "react-dom"
import { HealthSensors } from "./CmfMonitoring"
import { useState } from "react"
import { WorkoutPulse } from "./CmfWorkoutPulse"
import { HeartPulse } from "lucide-react"
import type { WatchModel } from "../device/watchModels"
import { Trends } from "./CmfTrends"
import { DaySummary } from "./CmfDay"
import type { Run } from "./CmfPanel"
import type { Session } from "../device/cmf/session"
import { pulseMinutes } from "../device/cmf/measurements"
import { sportNames } from "../device/cmf/sports"

type Result = Awaited<ReturnType<Session["history"]>>
const primary = "pill bg-ink text-page w-full"
const action = "pill bg-tile"
const note = "text-xs leading-relaxed text-soft"
const group = "space-y-3 border-t border-soft/15 pt-4"
export { sportNames }
type Pulse = NonNullable<Result["latestPulse"]>

function PulseReading({ sample }: { sample: Pulse }) {
  const date = new Date(sample.time * 1000)
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-tile p-4 tabular-nums">
      <HeartPulse size={26} className="shrink-0 text-accent" aria-hidden="true" />
      <div>
        <p className={note}>Dernier pouls de l’historique</p>
        <p className="text-2xl font-medium">{sample.bpm} bpm</p>
        <p className={note}>
          Mesuré le{" "}
          <time dateTime={date.toISOString()}>
            {date.toLocaleString("fr-FR", { dateStyle: "medium", timeStyle: "medium" })}
          </time>
        </p>
      </div>
    </div>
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
function TransferDetails({ result }: { result: Result }) {
  const hint = result.hint
  const [checked, setChecked] = useState<boolean>()
  return (
    <details className="space-y-2 text-xs leading-relaxed text-soft">
      <summary className="cursor-pointer py-2">Détails du transfert</summary>
      <p>Trames reçues pendant la synchronisation, sans leur contenu.</p>
      <p className="font-mono">
        A057 · {result.header === undefined ? "absent" : result.header + " octets"}
        <br />
        {result.packets.length
          ? result.packets.map(([id, n]) => (
              <span className="block" key={id}>
                {id} × {n}
              </span>
            ))
          : "Aucune autre trame de données"}
      </p>
      {hint && (
        <form
          className="space-y-2 border-t border-soft/15 pt-3"
          onSubmit={(event) => {
            event.preventDefault()
            setChecked(Number(new FormData(event.currentTarget).get("bpm")) === hint.value)
          }}
        >
          <p className="font-medium text-ink">Vérification expérimentale</p>
          <p>
            Le message de la montre contient une valeur à{" "}
            {new Date(hint.time * 1000).toLocaleString("fr-FR")}. Elle pourrait correspondre au pouls.
            Elle reste hors de l’historique.
          </p>
          <label className="block space-y-1">
            <span>Pouls affiché sur la montre à cet instant</span>
            <input
              required
              name="bpm"
              inputMode="numeric"
              type="number"
              min={30}
              max={240}
              onChange={() => setChecked(undefined)}
              className="w-full rounded-xl bg-tile px-3 py-2 text-base text-ink"
            />
          </label>
          <button className={action}>Comparer localement</button>
          {checked !== undefined && (
            <p role="status">
              {checked
                ? "Les deux valeurs coïncident. Ce message reste à confirmer."
                : "Les valeurs ne correspondent pas."}
            </p>
          )}
        </form>
      )}
    </details>
  )
}

export function Measurements({
  run,
  id,
  visible,
  dashboard,
  busy,
  limited = false,
  session,
}: {
  run: Run
  id: WatchModel["id"]
  visible: boolean
  dashboard: HTMLDivElement | null
  busy: boolean
  limited?: boolean
  session: Session | null
}) {
  const [received, setReceived] = useState<Pulse>()
  const [routes, setRoutes] = useState(false)
  const [result, setResult] = useState<Result>()
  const [progress, setProgress] = useState<{ count: number; latest?: Pulse }>()

  useTransferWakeLock(!!progress)

  function sync() {
    const warning = routes ? " Le transfert inclut vos parcours GPS." : ""
    if (
      !confirm(
        "Lire les données de santé de la montre dans cette fenêtre ?" +
          warning +
          " Cette lecture peut réduire les données disponibles pour une autre application.",
      )
    )
      return
    run(async (s) => {
      dashboard?.scrollIntoView({ block: "start" })
      setProgress({ count: 0 })
      try {
        const data = await s.history((count, latest) => setProgress({ count, latest }), routes)
        setResult(data)
        if (!data.count && !data.skipped) return "Synchronisation terminée."
        return (
          "Transfert terminé · " +
          data.count +
          " nouveaux relevés · " +
          data.skipped +
          " éléments ignorés"
        )
      } finally {
        setProgress(undefined)
      }
    })
  }

  const latest = progress?.latest ?? result?.latestPulse
  const fresh = received && (!latest || received.time > latest.time) ? received : undefined
  const hasData =
    !!result &&
    (result.rows.length > 0 || result.workouts.length > 0 || result.coachEntries !== undefined)
  const syncPanel = (
    <>
      {id === "D398" && session && (
        <CmfPulse session={session} busy={busy} sample={fresh} onSample={setReceived} />
      )}
      <button className={primary} disabled={busy} onClick={sync}>
        {progress ? "Synchronisation…" : "Synchroniser mes mesures"}
      </button>
    </>
  )
  const status = (
    <>
      {progress && (
        <p role="status" className={note}>
          Lecture en cours · {progress.count} relevés. Gardez cette fenêtre ouverte.
        </p>
      )}
      {latest && !fresh && <PulseReading sample={latest} />}
      {result && !progress && !result.count && !fresh && (
        <div className="space-y-1" role="status">
          <p className="font-medium">
            {result.skipped
              ? "Relevés non reconnus"
              : result.unknown
                ? "Messages reçus sans relevé reconnu"
                : "Aucun nouveau relevé"}
          </p>
          <p className={note}>
            {hasData
              ? "Les mesures précédentes de cette session restent disponibles."
              : id === "D398" && (result.skipped || result.unknown)
                ? "Consultez les codes dans « Détails du transfert » pour identifier les messages de la montre."
                : "Attendez que la montre affiche un résultat, puis relancez la synchronisation. Les données déjà lues par une autre application peuvent ne plus être transmises."}
          </p>
        </div>
      )}
      {result && hasData && !latest && !fresh && (
        <p className={note}>Aucune mesure de pouls hors séance dans les données reçues.</p>
      )}
      {result && hasData && !progress && (
        <div className="space-y-5">
          <DaySummary rows={result.rows} workouts={result.workouts} id={id} />
          <Week sessions={result.workouts} />
          {result.coachEntries !== undefined && (
            <p className={note}>
              Programme du coach · {result.coachEntries} élément{result.coachEntries === 1 ? "" : "s"}{" "}
              sur la montre
            </p>
          )}
          <details className="space-y-3">
            <summary className="cursor-pointer py-2 font-medium">Tendances sur 7 ou 30 jours</summary>
            <Trends rows={result.rows} workouts={result.workouts} />
          </details>
        </div>
      )}
      {result && !progress && id === "D398" && <TransferDetails result={result} />}
    </>
  )
  if (limited) {
    const content = (
      <>
        {syncPanel}
        {status}
      </>
    )
    return dashboard ? createPortal(content, dashboard) : content
  }

  return (
    <section className={group}>
      {dashboard &&
        createPortal(
          <>
            {syncPanel}
            {status}
          </>,
          dashboard,
        )}
      <h3 className="text-lg font-medium">Activité et santé</h3>
      <p className={note}>
        Pour récupérer les mesures enregistrées par la montre, lancez une synchronisation. Le bilan reste
        dans cette fenêtre jusqu’à la fermeture de la session.
      </p>
      <button className={primary} onClick={sync}>
        Lire mon historique
      </button>
      {!dashboard && status}
      {visible && id === "D398" && <WorkoutPulse run={run} />}
      {visible && <HealthSensors run={run} />}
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
        Inclure les tracés GPS au prochain transfert pour voir mes parcours ici
      </label>
      {result?.workouts.some((workout) => workout.points.length > 0) && (
        <p className={note}>Décochez pour effacer les tracés reçus et garder les autres relevés.</p>
      )}
      {id !== "D395" && <ActiveScore run={run} />}
      {id === "D399" && <Monitoring run={run} />}
    </section>
  )
}
