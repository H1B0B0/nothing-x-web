import { CmfQuickActions } from "./CmfQuickActions"
import { ExportReminders } from "./CmfCalendar"
import {
  Watch,
  Globe2,
  Hand,
  Moon,
  ListChecks,
  Bed,
  CalendarHeart,
  LayoutGrid,
  Minus,
} from "lucide-react"
import { RowTitle } from "./CmfNavigation"
import { useEffect, useRef, useState } from "react"
import { cities } from "../device/cmf/cities"
import {
  quick,
  quiet,
  clocks,
  cycle,
  localTime,
  sleepTarget,
  tasks,
  type Edit,
  type Section,
  type Task,
} from "../device/cmf/planner"
import { widgets, alternatives } from "../device/cmf/personal"
import type { Bytes } from "../device/cmf/frames"
import type { Run } from "./CmfPanel"
import { Select } from "./Controls"
import { sportNames } from "./CmfMeasurements"

const field = "w-full rounded-xl bg-tile px-3 py-3"
const saveButton = "pill w-full bg-ink text-page"
const note = "text-xs leading-relaxed text-soft"
const group = "space-y-3 border-t border-soft/15 pt-2"
const icons = {
  crown: Watch,
  rotate: Hand,
  shake: Hand,
  clocks: Globe2,
  quick: Hand,
  quiet: Moon,
  tasks: ListChecks,
  sleep: Bed,
  cycle: CalendarHeart,
  screens: LayoutGrid,
}
const names = {
  crown: "Raccourcis de la couronne",
  rotate: "Rotation du poignet",
  shake: "Secousse du poignet",
  quick: "Gestes rapides",
  quiet: "Ne pas déranger · Horaires",
  screens: "Widgets",
  clocks: "Horloge mondiale",
  tasks: "Rappels",
  cycle: "Suivi du cycle",
  sleep: "Objectif de sommeil",
}
type Save = (edit: Edit) => void
type Props = { data: Bytes; save: Save }

function WorldClock({ data, save }: Props) {
  const { ids } = clocks(data)
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 15000)
    return () => clearInterval(timer)
  }, [])
  return (
    <>
      <p className={note}>
        Heures calculées par le navigateur. Vérifiez le décalage d’été sur la montre. Sa table des villes
        peut différer selon la version.
      </p>
      {ids.map((id) => (
        <div key={id} className="row gap-2">
          <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{cities[id][0]}</span>
          <span className="font-mono text-lg">{localTime(id, now)}</span>
          {ids.length > 1 && (
            <button
              className="grid size-11 shrink-0 place-items-center rounded-full bg-tile hover:brightness-125"
              title={"Retirer " + cities[id][0]}
              aria-label={"Retirer " + cities[id][0]}
              onClick={() => save({ kind: "clocks", remove: id })}
            >
              <Minus aria-hidden="true" size={16} />
            </button>
          )}
        </div>
      ))}
      {!ids.length && (
        <p className={note}>
          Ajoutez une première ville avec Nothing X pour identifier le format de la montre.
        </p>
      )}
      {ids.length > 0 && ids.length < 20 && (
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault()
            save({ kind: "clocks", add: Number(new FormData(e.currentTarget).get("cityId")) })
          }}
        >
          <Select aria-label="Ville à ajouter" name="cityId" required defaultValue="">
            <option disabled value="">
              Choisir une ville
            </option>
            {Object.entries(cities)
              .filter(([id]) => !ids.includes(+id))
              .sort((a, b) => a[1][0].localeCompare(b[1][0], "fr"))
              .map(([id, [name]]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
          </Select>
          <button className={saveButton}>Ajouter la ville</button>
        </form>
      )}
    </>
  )
}
const repeats = [
  "Une fois",
  "Chaque jour",
  "Chaque semaine",
  "Chaque mois",
  "Chaque année",
  "Jours choisis",
]
function localDate(at: number) {
  const d = new Date(at * 1000)
  return new Date(+d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}
function TaskForm({ task, save }: { task?: Task; save: Save }) {
  const [repeat, setRepeat] = useState(task?.repeat ?? 0)
  const [error, setError] = useState("")
  return (
    <details className="space-y-3 rounded-xl border border-soft/20 p-3">
      <summary className="cursor-pointer break-words">
        {task ? (
          <>
            {task.title}
            <span className="mt-1 block text-xs text-soft">
              {new Date(task.at * 1000).toLocaleString("fr-FR")} ·{" "}
              {task.done ? "Terminé" : task.enabled ? repeats[task.repeat] : "En pause"}
            </span>
          </>
        ) : (
          "Créer un rappel"
        )}
      </summary>
      <form
        autoComplete="off"
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault()
          const f = new FormData(e.currentTarget)
          const value = String(f.get("at"))
          const at = task && localDate(task.at) === value ? task.at : Date.parse(value) / 1000
          const title = String(f.get("taskTitle")).trim()
          if (!title || new TextEncoder().encode(title).length > 150)
            return setError("Saisissez un titre de 150 octets maximum.")
          if (!Number.isFinite(at) || localDate(at) !== value || (!task && at <= Date.now() / 1000))
            return setError("Vérifiez la date et l’heure du rappel.")
          const days = f.getAll("day").reduce<number>((n, v) => n | Number(v), 0)
          if (repeat === 5 && !days) return setError("Choisissez au moins un jour.")
          setError("")
          save({
            kind: "tasks",
            task: {
              id: task?.id ?? 0,
              title,
              enabled: f.has("on"),
              done: f.has("done"),
              days,
              repeat,
              at,
            },
          })
        }}
      >
        <label className="block">
          Titre du rappel
          <input
            className={field}
            name="taskTitle"
            defaultValue={task?.title}
            maxLength={150}
            required
          />
        </label>
        <label className="block">
          Date et heure locales
          <input
            className={field}
            type="datetime-local"
            name="at"
            defaultValue={task ? localDate(task.at) : ""}
            required
          />
        </label>
        <Select aria-label="Répétition" value={repeat} onChange={(e) => setRepeat(+e.target.value)}>
          {repeats.map((text, i) => (
            <option key={text} value={i}>
              {text}
            </option>
          ))}
        </Select>
        {repeat === 5 && (
          <div className="flex flex-wrap gap-3">
            {["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"].map((day, i) => (
              <label key={day}>
                <input
                  name="day"
                  type="checkbox"
                  value={1 << i}
                  defaultChecked={!!((task?.days ?? 0) & (1 << i))}
                />{" "}
                {day}
              </label>
            ))}
          </div>
        )}
        <label className="block">
          <input name="on" type="checkbox" defaultChecked={task?.enabled ?? true} /> Rappel actif
        </label>
        {task && (
          <label className="block">
            <input name="done" type="checkbox" defaultChecked={task.done} /> Terminé
          </label>
        )}
        {error && <p role="alert">{error}</p>}
        <button className={saveButton}>Enregistrer le rappel</button>
        {task && (
          <button
            type="button"
            className="pill bg-tile"
            onClick={() => save({ kind: "tasks", remove: task.id })}
          >
            Supprimer le rappel
          </button>
        )}
      </form>
    </details>
  )
}
function Cycle({ data, save }: Props) {
  const c = cycle(data)
  return (
    <form
      className="space-y-3"
      autoComplete="off"
      onSubmit={(e) => {
        e.preventDefault()
        const f = new FormData(e.currentTarget)
        save({
          kind: "cycle",
          enabled: f.has("enabled"),
          notify: f.has("notify"),
          length: Number(f.get("length")),
          period: Number(f.get("period")),
        })
      }}
    >
      <p className={note}>
        Les dates et les alertes individuelles existantes sont conservées. Les estimations de la montre
        ne permettent pas de déterminer les jours sans risque de grossesse.
      </p>
      <label className="block">
        <input name="enabled" type="checkbox" defaultChecked={c.enabled} /> Prévisions de la montre
      </label>
      <label className="block">
        <input name="notify" type="checkbox" defaultChecked={c.notify} /> Notifications du cycle
      </label>
      <label className="block">
        Durée du cycle en jours
        <input
          className={field}
          name="length"
          type="number"
          defaultValue={c.length}
          min={15}
          max={90}
          required
        />
      </label>
      <label className="block">
        Durée des règles en jours
        <input
          className={field}
          name="period"
          type="number"
          defaultValue={c.period}
          min={2}
          max={15}
          required
        />
      </label>
      <button className={saveButton}>Enregistrer le suivi</button>
    </form>
  )
}
function Screens({ data, save, readOnly }: Props & { readOnly: boolean }) {
  const rows = widgets(data)
  return (
    <>
      {rows.map((row, i) => (
        <div key={i} className="space-y-2">
          <div className="row gap-2">
            <p className={note}>
              Écran {i + 1}
              {readOnly ? " · Lecture seule" : ""}
            </p>
            {!readOnly && i > 0 && (
              <button className="pill bg-tile" onClick={() => save({ kind: "screens", first: i })}>
                Placer en tête
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {row.map((card, j) => (
              <span className="rounded-xl bg-tile px-3 py-2" key={j}>
                {card.sport ? (sportNames[card.sport] ?? "Sport " + card.sport) : card.name}
              </span>
            ))}
          </div>
          {!readOnly && row.some((t) => !("full" in t) && alternatives(t.id).length > 0) && (
            <details className="space-y-3">
              <summary className="cursor-pointer text-sm">Modifier les widgets</summary>
              {row.map((card, j) => {
                const choices = alternatives(card.id)
                if (!choices.length) return null
                return (
                  <form
                    key={j}
                    className="space-y-2"
                    onSubmit={(e) => {
                      e.preventDefault()
                      save({
                        kind: "screens",
                        row: i,
                        tile: j,
                        replace: Number(new FormData(e.currentTarget).get("widget")),
                      })
                    }}
                  >
                    <Select
                      aria-label={"Écran " + (i + 1) + " · Widget " + (j + 1)}
                      name="widget"
                      defaultValue={card.id}
                    >
                      {choices.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </Select>
                    <button className="pill bg-tile">Remplacer le widget {j + 1}</button>
                  </form>
                )
              })}
            </details>
          )}
        </div>
      ))}
      {!readOnly && (
        <button className={saveButton} onClick={() => save({ kind: "screens", loop: !data[1] })}>
          {data[1] ? "Désactiver" : "Activer"} le défilement en boucle
        </button>
      )}
    </>
  )
}
function QuietHours({ data, save }: Props) {
  const current = quiet(data)
  const [mode, setMode] = useState(current.mode)
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault()
        const f = new FormData(e.currentTarget)
        if (mode !== "off" && mode !== "always" && mode !== "scheduled") return
        save({ kind: "quiet", mode, start: String(f.get("start")), end: String(f.get("end")) })
      }}
    >
      <p className={note}>
        Coupe les alertes sur la montre, y compris les appels. Un horaire qui passe minuit se termine le
        lendemain.
      </p>
      <Select
        aria-label="Mode silencieux de la montre"
        value={mode}
        onChange={(e) => setMode(e.target.value)}
      >
        <option value="off">Désactivé</option>
        <option value="always">Toujours silencieux</option>
        <option value="scheduled">Selon un horaire</option>
      </Select>
      {mode === "scheduled" && (
        <div className="grid grid-cols-2 gap-3">
          <label>
            Début
            <input className={field} name="start" type="time" required defaultValue={current.start} />
          </label>
          <label>
            Fin
            <input className={field} name="end" type="time" required defaultValue={current.end} />
          </label>
        </div>
      )}
      <button className={saveButton}>Enregistrer le mode silencieux</button>
    </form>
  )
}
function Content({ section, data, save, readOnly }: Props & { section: Section; readOnly: boolean }) {
  switch (section) {
    case "shake":
    case "rotate":
    case "crown":
      return (
        <CmfQuickActions
          data={data}
          section={section}
          save={(actions) => save({ kind: section, actions })}
        />
      )
    case "quick":
      return (
        <>
          <p className={note}>
            Les actions associées restent inchangées. Ce mode peut réduire l’autonomie.
          </p>
          <button className={saveButton} onClick={() => save({ kind: "quick", enabled: !quick(data) })}>
            {quick(data) ? "Désactiver" : "Activer"} les gestes rapides
          </button>
        </>
      )
    case "quiet":
      return <QuietHours data={data} save={save} />
    case "screens":
      return <Screens data={data} save={save} readOnly={readOnly || data[2] > 7} />
    case "clocks":
      return <WorldClock data={data} save={save} />
    case "cycle":
      return <Cycle data={data} save={save} />
    case "tasks": {
      const entries = tasks(data)
      return (
        <>
          {entries.map((t) => (
            <TaskForm key={t.id} task={t} save={save} />
          ))}
          {entries.length < 40 && <TaskForm save={save} />}
          <ExportReminders entries={entries} />
        </>
      )
    }
    case "sleep":
      return (
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault()
            save({ kind: "sleep", minutes: Number(new FormData(e.currentTarget).get("minutes")) })
          }}
        >
          <label>
            Durée en minutes
            <input
              className={field}
              required
              name="minutes"
              type="number"
              min={240}
              max={1440}
              defaultValue={sleepTarget(data)}
            />
          </label>
          <button className={saveButton}>Enregistrer l’objectif de sommeil</button>
        </form>
      )
  }
}
export function Planner({
  section,
  run,
  readOnly = false,
}: {
  section: Section
  run: Run
  readOnly?: boolean
}) {
  const [data, setData] = useState<Bytes>()
  const [revision, setRevision] = useState(0)
  const epoch = useRef(0)
  function clear() {
    epoch.current++
    setData(undefined)
  }
  function load(edit?: Edit) {
    if (
      edit &&
      (!data ||
        !confirm(
          ("remove" in edit
            ? "Supprimer cet élément et remplacer la liste"
            : "Appliquer ces changements") + " sur la montre ?",
        ))
    )
      return
    if (
      !edit &&
      section === "cycle" &&
      !confirm(
        "Afficher les données privées du cycle dans cette fenêtre ? Elles disparaissent à la fermeture de cette section.",
      )
    )
      return
    const previous = data
    run(async (s) => {
      clear()
      const token = epoch.current
      const b = edit && previous ? await s.editPlanner(previous, edit) : await s.planner(section)
      if (epoch.current === token) {
        setRevision(token)
        setData(b)
      }
      return names[section] + (edit ? " · modification vérifiée sur la montre." : " · lecture reçue.")
    })
  }
  const body = (
    <>
      <button className={section === "screens" ? "pill bg-tile" : saveButton} onClick={() => load()}>
        {section === "screens" ? "Lire les widgets" : "Lire · " + names[section]}
      </button>
      {data && <Content key={revision} data={data} section={section} save={load} readOnly={readOnly} />}
    </>
  )
  if (section === "screens") return <div className={group}>{body}</div>
  return (
    <details
      className={group}
      onToggle={(e) => {
        if (!e.currentTarget.open) clear()
      }}
    >
      <RowTitle icon={icons[section]}>{names[section]}</RowTitle>
      <p className={note}>
        Lisez le réglage avant de le modifier. La montre doit confirmer chaque changement.
      </p>
      {body}
    </details>
  )
}
