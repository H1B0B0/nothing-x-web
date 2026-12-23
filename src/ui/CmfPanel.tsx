import { useEffect, useRef, useState } from "react"
import DialEditor from "./DialEditor"
import { watchModels, type WatchModel } from "../device/watchModels"
import { parseOwnerKey, type Bytes } from "../device/cmf/frames"
import { gpx } from "../device/cmf/workouts"
import { sports, alarms, reminder, quietHours } from "../device/cmf/records"
import { recordNames } from "../device/watchData"
import { Session, type Battery, type Option, type Setting } from "../device/cmf/session"
import { Personal } from "./CmfPersonal"
import { CmfWeather } from "./CmfWeather"
import { CmfPlayer } from "./CmfPlayer"
import { Select } from "./Controls"

export type Run = (job: (s: Session) => Promise<string>) => void
type Result = Awaited<ReturnType<Session["history"]>>
const primary = "pill bg-ink text-page w-full"
const action = "pill bg-tile"
const input = "rounded-xl bg-tile px-3 py-3 w-full min-w-0"
const note = "text-xs leading-relaxed text-soft"
const group = "space-y-3 border-t border-soft/15 pt-4"
const settings: Record<Setting, string> = {
  wake: "Lever du poignet",
  dnd: "Ne pas déranger",
  calls: "Rappel d’appel",
  alarm: "Alarmes",
  sports: "Ordre des sports",
  standing: "Rappel de mouvement",
  water: "Rappel d’hydratation",
}
const choices: Record<Option, string[]> = {
  hours: ["Heure", "24 h", "12 h"],
  distance: ["Distance", "km", "mi"],
  temperature: ["Température", "°C", "°F"],
  pulse: ["Suivi cardiaque", "Arrêter", "Activer"],
  oxygen: ["Suivi SpO₂", "Arrêter", "Activer"],
  stress: ["Suivi du stress", "Arrêter", "Activer"],
}

const sportNames: Record<number, string> = {
  1: "Marche",
  2: "Course",
  3: "Course en salle",
  4: "Marche en montagne",
  5: "Vélo",
  6: "Corde à sauter",
  8: "Basket",
  10: "Tennis de table",
  12: "Tennis",
  14: "Rameur",
  15: "Yoga",
  16: "Entraînement libre",
  19: "Musculation",
  24: "Elliptique",
  25: "Marche en salle",
  26: "Randonnée",
  33: "Boxe",
  38: "Tapis de course",
  44: "Pilates",
  92: "HIIT",
  114: "Vélo en salle",
}
function Editor({
  setting,
  data,
  apply,
}: {
  setting: Setting
  data: Bytes
  apply: (enabled: boolean, value: string, index: number, fields?: FormData) => void
}) {
  if (setting === "sports")
    return (
      <div className="max-h-72 overflow-auto">
        {sports(data).map((code, index) => (
          <div className="row py-2" key={code}>
            <span>
              {index + 1} · {sportNames[code] ?? "Sport " + code}
            </span>
            {index > 0 && (
              <button className={action} onClick={() => apply(false, "", index)}>
                En premier
              </button>
            )}
          </div>
        ))}
      </div>
    )
  const list = setting === "alarm" ? alarms(data) : []
  const interval = setting === "water" || setting === "standing" ? reminder(data) : undefined
  const rows = list.length
    ? list.map((a) => ({
        label: a.name || "Alarme " + (a.index + 1),
        enabled: a.enabled,
        value: new Date(a.seconds * 1000).toISOString().slice(11, 16),
      }))
    : setting === "alarm"
      ? []
      : [{ label: settings[setting], enabled: !!data.at(-1), value: "" }]
  if (interval)
    rows[0] = { label: settings[setting], enabled: interval.enabled, value: String(interval.minutes) }
  if (!rows.length) return <p>Aucune alarme reçue.</p>
  return rows.map(({ label, enabled, value }, i) => (
    <form
      key={i}
      className="space-y-3 rounded-2xl border border-soft/20 p-3"
      onSubmit={(e) => {
        e.preventDefault()
        const fields = new FormData(e.currentTarget)
        apply(fields.has("enabled"), String(fields.get("value") ?? ""), i, fields)
      }}
    >
      <label className="flex items-center gap-3 break-all">
        <input name="enabled" type="checkbox" className="size-5 shrink-0" defaultChecked={enabled} />
        {label}
      </label>
      {setting === "alarm" && (
        <label className="block">
          Nom de l’alarme
          <input
            name="label"
            className={input}
            defaultValue={list[i].name}
            maxLength={32}
            autoComplete="off"
          />
        </label>
      )}
      {interval &&
        quietHours(data)?.map((time, j) => (
          <label className="block" key={j}>
            {j ? "Fin du silence" : "Début du silence"}
            <input name={j ? "to" : "from"} className={input} type="time" required defaultValue={time} />
          </label>
        ))}
      {value && (
        <label className="block">
          {interval ? "Intervalle en minutes" : "Heure"}
          <input
            name="value"
            className={input}
            type={interval ? "number" : "time"}
            required
            min={interval ? 1 : undefined}
            max={interval ? 180 : undefined}
            defaultValue={value}
          />
        </label>
      )}
      <button className={primary}>Enregistrer</button>
    </form>
  ))
}

function Settings({ run }: { run: Run }) {
  const [setting, setSetting] = useState<Setting>("wake")
  const [data, setData] = useState<Bytes>()
  const [edition, setEdition] = useState(0)
  return (
    <section className={group}>
      <h3>Réglages de la montre</h3>
      <Select
        aria-label="Réglage à lire"
        value={setting}
        onChange={(e) => {
          setSetting(e.target.value as Setting)
          setData(undefined)
        }}
      >
        {Object.entries(settings).map(([k, label]) => (
          <option key={k} value={k}>
            {label}
          </option>
        ))}
      </Select>
      <button
        className={primary}
        onClick={() =>
          run(async (s) => {
            setData(undefined)
            setData(await s.read(setting))
            return "Lecture reçue · " + settings[setting]
          })
        }
      >
        Lire sur la montre
      </button>
      {data && (
        <Editor
          key={edition}
          setting={setting}
          data={data}
          apply={(enabled, value, index, fields) => {
            if (
              !confirm(
                setting === "alarm"
                  ? "Réécrire la liste des alarmes avec cette modification ?"
                  : "Modifier ce réglage sur la montre ?",
              )
            )
              return
            run(async (s) => {
              setData(undefined)
              setData(await s.change(setting, data, enabled, value, index, fields))
              setEdition((v) => v + 1)
              return "Valeur vérifiée sur la montre · " + settings[setting]
            })
          }}
        />
      )}
    </section>
  )
}

function Faces({ run }: { run: Run }) {
  const [faces, setFaces] = useState<Awaited<ReturnType<Session["faces"]>>>()
  return (
    <section className={group}>
      <button
        className={action}
        onClick={() =>
          run(async (s) => {
            setFaces(undefined)
            const list = await s.faces()
            setFaces(list)
            return list.ids.length + " cadrans sur " + list.capacity
          })
        }
      >
        Lire les cadrans installés
      </button>
      {faces && (
        <ol className="flex flex-wrap gap-2">
          {faces.ids.map((face, i) => (
            <li className="rounded-full bg-tile px-3 py-2" key={i}>
              {face === 0xffffffff ? "Photo" : "Nº " + face}
              {faces.index === i && " · actif"}
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}
function Photo({ run }: { run: Run }) {
  const [progress, setProgress] = useState<number>()
  return (
    <details className={group}>
      <summary className="cursor-pointer">Installer un cadran photo · Essai</summary>
      <p className={note}>
        Une place libre est nécessaire. Le fond est transmis par Bluetooth sans chiffrement applicatif
        des pixels. Choisissez une image non sensible. Gardez cette fenêtre visible.
      </p>
      <DialEditor
        model={watchModels.find((m) => m.id === "D398")}
        install={(full, thumb, style) => {
          if (
            confirm(
              "Ajouter et activer ce cadran sur la Watch Pro 2 ? Transfert expérimental. Une coupure peut laisser un cadran incomplet.",
            )
          )
            run(async (s) => {
              setProgress(0)
              try {
                return await s.installPhoto(full, thumb, style, setProgress)
              } finally {
                setProgress(undefined)
              }
            })
        }}
      />
      {progress !== undefined && <p role="status">Envoi · {progress} %</p>}
    </details>
  )
}
function Cards({ run }: { run: Run }) {
  const [screens, setScreens] = useState<Awaited<ReturnType<Session["cards"]>>>()
  return (
    <section className={group}>
      <button
        className={action}
        onClick={() =>
          run(async (s) => {
            setScreens(undefined)
            const list = await s.cards()
            setScreens(list)
            return list.length + " écrans de widgets."
          })
        }
      >
        Lire les widgets
      </button>
      {screens?.map((row, i) => (
        <div key={i} className="space-y-2">
          <p className={note}>Écran {i + 1} · Lecture seule</p>
          <div className="flex flex-wrap gap-2">
            {row.map((card, j) => (
              <span className="rounded-xl bg-tile px-3 py-2" key={j}>
                {card.sport ? (sportNames[card.sport] ?? "Sport " + card.sport) : card.name}
              </span>
            ))}
          </div>
        </div>
      ))}
    </section>
  )
}

function Options({ run }: { run: Run }) {
  return (
    <details className={group}>
      <summary className="cursor-pointer">Unités, suivi et objectifs</summary>
      <p className={note}>
        Envoi sans relecture. Le suivi enregistre des données de santé sur la montre et consomme de la
        batterie. Les alertes médicales restent inchangées.
      </p>
      {Object.entries(choices).map(([id, [label, ...values]]) => (
        <div key={id} className="flex flex-wrap items-center justify-between gap-2">
          <span>{label}</span>
          <div className="flex gap-1">
            {values.map((text, i) => (
              <button
                key={text}
                className={action}
                onClick={() => {
                  if (confirm(label + " · " + text + " sur la montre ?"))
                    run((s) => s.configure(id as Option, !!i))
                }}
              >
                {text}
              </button>
            ))}
          </div>
        </div>
      ))}
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault()
          const fields = new FormData(e.currentTarget)
          if (confirm("Remplacer ensemble les trois objectifs quotidiens de la montre ?"))
            run((s) =>
              s.targets(
                Number(fields.get("Pas")),
                Number(fields.get("Mètres")),
                Number(fields.get("kcal")),
              ),
            )
        }}
      >
        <div className="grid grid-cols-3 gap-2">
          {(
            [
              ["Pas", 2000, 30000],
              ["Mètres", 1000, 65000],
              ["kcal", 100, 5000],
            ] as const
          ).map(([label, min, max]) => (
            <label key={label}>
              {label}
              <input className={input} name={label} type="number" min={min} max={max} required />
            </label>
          ))}
        </div>
        <button className={primary}>Remplacer les objectifs</button>
      </form>
    </details>
  )
}
function Measurements({ run }: { run: Run }) {
  const [routes, setRoutes] = useState(false)
  const [result, setResult] = useState<Result>()
  const [count, setCount] = useState(0)
  return (
    <section className={group}>
      <h3>Activité et santé</h3>
      <p className={note}>
        Lit l’historique disponible. Cela peut modifier ce qui reste à synchroniser avec une autre
        application. Gardez cette fenêtre visible pendant le transfert. Les résultats disparaissent à la
        fermeture de la session.
      </p>
      <label className="flex items-start gap-2">
        <input
          className="size-5 shrink-0"
          type="checkbox"
          checked={routes}
          onChange={(e) => {
            setRoutes(e.target.checked)
            setResult(undefined)
            setCount(0)
          }}
        />{" "}
        Inclure les tracés GPS de mes séances pour un export GPX local
      </label>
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
      {result && (
        <div className="max-h-80 space-y-3 overflow-auto">
          <p className={note}>
            Relevés disponibles par jour local. Moyennes indicatives. Certains formats peuvent manquer.
          </p>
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
              {w.steps !== undefined && (
                <p>
                  {w.steps} pas · {w.metres} m
                </p>
              )}
              {w.running && (
                <>
                  <p>
                    Allure moyenne · {w.running.pace} s/km · Meilleure · {w.running.bestPace} s/km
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
                  <p>Score d’activité · {Math.round(w.extra.score)}</p>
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
              {day.steps !== undefined && (
                <p>
                  {day.steps} pas · {day.metres} m · {day.kcal?.toFixed(1)} kcal
                </p>
              )}
              {day.sleepSeconds !== undefined && (
                <p>Sommeil · {Math.round(day.sleepSeconds / 60)} min</p>
              )}
              {Object.entries(day.metrics).map(([key, v]) => (
                <p key={key}>
                  {recordNames[key as keyof typeof recordNames]} · {Math.round(v.sum / v.count)}
                  {key === "oxygen" ? " %" : key === "stress" ? "" : " bpm"}
                </p>
              ))}
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
function Clock({ check }: { check: (observed: string, start: Date) => void }) {
  const [start, setStart] = useState<Date>()
  return (
    <div className={group}>
      <p>
        La montre ne répond pas à la lecture de batterie. Certaines versions demandent une mise à
        l’heure.
      </p>
      <p className="font-medium">
        Reculer l’heure peut réinitialiser une Watch Pro 2. En cas de doute, fermez la session.
      </p>
      {!start ? (
        <button className={action} onClick={() => setStart(new Date())}>
          Vérifier le décalage
        </button>
      ) : (
        <>
          <p>
            Au début du contrôle, cet appareil affichait {start.toLocaleString("fr-FR")}. Saisissez la
            date et l’heure lues sur votre montre à cet instant. Contrôle valable 90 secondes.
          </p>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault()
              const value = String(new FormData(e.currentTarget).get("observed"))
              if (
                confirm(
                  "Avancer la montre à l’heure actuelle de cet appareil ? Un recul peut effacer les données.",
                )
              )
                check(value, start)
            }}
          >
            <input
              aria-label="Date et heure lues sur la montre"
              name="observed"
              type="datetime-local"
              step="1"
              className={input}
              required
            />
            <label className="flex gap-2">
              <input type="checkbox" required />
              Même date, même fuseau et montre réellement en retard de 1 à 5 minutes. J’accepte le risque
              de réinitialisation.
            </label>
            <button className={primary}>Avancer à l’heure actuelle</button>
            <button className={action} type="button" onClick={() => setStart(undefined)}>
              Annuler le contrôle
            </button>
          </form>
        </>
      )}
    </div>
  )
}
export default function CmfPanel({
  server,
  id,
}: {
  server: BluetoothRemoteGATTServer
  id: WatchModel["id"]
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const current = useRef<Session | null>(null)
  const [music, setMusic] = useState(false)
  const [active, setActive] = useState(false)
  const [battery, setBattery] = useState<Battery>()
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState("")
  function stop(message = "Session fermée.") {
    if (inputRef.current) inputRef.current.value = ""
    current.current?.close()
    current.current = null
    setMusic(false)
    setActive(false)
    setBattery(undefined)
    setBusy(false)
    setStatus(message)
  }
  useEffect(() => {
    function hide() {
      if (document.hidden) stop("Session fermée en arrière-plan.")
    }
    document.addEventListener("visibilitychange", hide)
    return () => {
      document.removeEventListener("visibilitychange", hide)
      current.current?.close()
      current.current = null
    }
  }, [])
  useEffect(() => {
    if (!active) return
    const expiry = setTimeout(() => stop("Session expirée."), 15 * 60 * 1000)
    return () => clearTimeout(expiry)
  }, [active])
  const run: Run = async (job) => {
    const session = current.current
    if (!session || busy || document.hidden) return
    setBusy(true)
    setStatus("Échange avec la montre…")
    try {
      const message = await job(session)
      if (current.current === session) setStatus(message)
    } catch (error) {
      if (current.current !== session) return
      const msg = error instanceof Error ? error.message : "Échange interrompu."
      if (!battery) stop(msg)
      else setStatus(msg)
    } finally {
      if (current.current === session) setBusy(false)
    }
  }
  return (
    <div className="mt-4 space-y-4 text-sm">
      <p className={note}>
        Accès expérimental · {id}. La session se ferme après 15 minutes, en arrière-plan ou en repliant
        ce panneau.
      </p>
      {status && (
        <p role="status" className="sticky top-2 z-10 rounded-2xl bg-tile p-4 shadow-sm">
          {status}
        </p>
      )}
      {active && (
        <button className={action} onClick={() => stop()}>
          {busy ? "Interrompre et fermer" : "Fermer la session"}
        </button>
      )}
      {music && current.current ? (
        <CmfPlayer session={current.current} exit={() => setMusic(false)} />
      ) : (
        <fieldset disabled={busy} className="min-w-0 space-y-4 disabled:opacity-60">
          {!active ? (
            <div className="space-y-3">
              <p>
                Pour une montre déjà associée dont vous possédez la clé CMF. Le jumelage Bluetooth seul
                ne fournit pas cette clé. Ne la partagez jamais. La PWA ne la sauvegarde pas.
              </p>
              <input
                type="password"
                autoComplete="off"
                ref={inputRef}
                aria-label="Clé CMF"
                placeholder="Clé CMF · 32 caractères hexadécimaux"
                spellCheck={false}
                className={input}
              />
              <button
                className={primary}
                onClick={() => {
                  const field = inputRef.current
                  if (!field || current.current) return
                  try {
                    const key = parseOwnerKey(field.value)
                    const s = new Session(server, id, (msg) => {
                      if (current.current === s) stop(msg)
                    })
                    current.current = s
                    setActive(true)
                    run(async (session) => {
                      const data = await session.open(key)
                      if (current.current === session) setBattery(data)
                      return data
                        ? "Session CMF ouverte."
                        : "Échange initial terminé. Aucune donnée reçue."
                    })
                  } catch {
                    setStatus("La clé doit contenir 32 caractères hexadécimaux.")
                  } finally {
                    field.value = ""
                  }
                }}
              >
                Ouvrir la session CMF
              </button>
            </div>
          ) : battery ? (
            <>
              <p>
                Batterie CMF · {battery.level} % {battery.charging && "· en charge"}
              </p>
              <div className="flex flex-wrap gap-2">
                <button className={action} onClick={() => setMusic(true)}>
                  Lecteur musical
                </button>
                <button
                  className={action}
                  onClick={() => {
                    if (confirm("Faire sonner ou vibrer la montre ?")) run((s) => s.find())
                  }}
                >
                  Faire sonner
                </button>
                {id !== "D399" && (
                  <button className={action} onClick={() => run((s) => s.notify())}>
                    Notification de test
                  </button>
                )}
              </div>
              <Settings run={run} />
              {id === "D398" && <Faces run={run} />}
              {id === "D398" && (
                <>
                  <Photo run={run} />
                  <Cards run={run} />
                </>
              )}
              <Options run={run} />
              <CmfWeather run={run} id={id} />
              <Personal run={run} id={id} />
              <Measurements run={run} />
            </>
          ) : (
            !busy && (
              <Clock
                check={(value, start) =>
                  run(async (s) => {
                    const data = await s.syncClock(value, start, true)
                    if (!data) throw Error("Heure envoyée. Aucune lecture reçue.")
                    if (current.current === s) setBattery(data)
                    return "Lecture de batterie reçue après envoi de l’heure."
                  })
                }
              />
            )
          )}
        </fieldset>
      )}
    </div>
  )
}
