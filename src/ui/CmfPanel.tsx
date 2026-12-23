import { HealthSensors } from "./CmfMonitoring"
import { CmfSync } from "./CmfSync"
import { CmfCalendar } from "./CmfCalendar"
import type { AudioDevice } from "../device/useSessions"
import { CmfAlerts } from "./CmfAlerts"
import {
  BellRing,
  BellDot,
  Music2,
  Power,
  SlidersHorizontal,
  ImagePlus,
  BatteryCharging,
  BatteryMedium,
  BatteryLow,
  BatteryFull,
} from "lucide-react"
import { RowTitle, WatchNav, type WatchSection } from "./CmfNavigation"
import { Planner } from "./CmfPlanner"
import { Measurements, sportNames } from "./CmfMeasurements"
import { useEffect, useEffectEvent, useRef, useState } from "react"
import DialEditor from "./DialEditor"
import { watchModels, type WatchModel } from "../device/watchModels"
import { forgetPairing, loadPairing } from "../device/cmf/pairStore"
import { parseOwnerKey, type Bytes } from "../device/cmf/frames"
import {
  ClockCheckError,
  sports,
  alarmOptions,
  reminder,
  reminderV2,
  quietHours,
} from "../device/cmf/records"
import { Session, type Battery, type Option, type Setting } from "../device/cmf/session"
import { Personal } from "./CmfPersonal"
import { CmfWeather } from "./CmfWeather"
import { CmfPlayer } from "./CmfPlayer"
import { CmfFinder } from "./CmfFinder"
import { Select } from "./Controls"

export type Run = (job: (s: Session) => Promise<string>) => void
const shortcut =
  "flex flex-col items-center justify-center gap-2 rounded-[20px] bg-tile px-1 py-4 text-xs font-medium leading-tight text-balance hover:brightness-110 [overflow-wrap:anywhere]"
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
}

const weekdays = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"]
function AlarmDays({ initial }: { initial: number }) {
  const [mask, setMask] = useState(initial)
  const count = weekdays.filter((_, i) => mask & (1 << i)).length
  const summary =
    count === 0 ? "Une seule fois" : count === 7 ? "Tous les jours" : count + " j par semaine"
  return (
    <fieldset className="min-w-0">
      <legend>Répétition</legend>
      <input type="hidden" name="repeat" value={mask} />
      <div className="my-2 grid grid-cols-7 gap-1">
        {weekdays.map((day, i) => {
          const selected = !!(mask & (1 << i))
          return (
            <button
              key={day}
              type="button"
              aria-label={day}
              aria-pressed={selected}
              className={"rounded-full py-3 text-xs " + (selected ? "bg-ink text-page" : "bg-tile")}
              onClick={() => setMask((m) => m ^ (1 << i))}
            >
              {day.slice(0, 2)}
            </button>
          )
        })}
      </div>
      <p className={note} aria-live="polite">
        {summary}
      </p>
    </fieldset>
  )
}

function Editor({
  id,
  setting,
  data,
  apply,
}: {
  id: WatchModel["id"]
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
  if (id === "D399" && (setting === "water" || setting === "standing")) {
    const r = reminderV2(data)
    return (
      <div className="space-y-2 rounded-2xl bg-tile p-4 tabular-nums">
        <p className="font-medium">
          {settings[setting]} · {r.enabled ? "Activé" : "Désactivé"}
        </p>
        <p>{r.minutes ? "Toutes les " + r.minutes + " min" : "Intervalle non défini"}</p>
        <p>
          Plage active · {r.start} – {r.end}
        </p>
        <p>Pause · {r.quiet ? r.quietStart + " – " + r.quietEnd : "Désactivée"}</p>
        <p className={note}>Lecture seule · Pour modifier ce rappel, utilisez la montre ou Nothing X.</p>
      </div>
    )
  }
  const options = setting === "alarm" ? alarmOptions(data, id) : undefined
  const list = options?.rows ?? []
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
  if (!rows.length) return <p>Aucune alarme reçue. Créez la première sur la montre.</p>
  return rows.map(({ label, enabled, value }, i) => (
    <form
      key={i}
      className="space-y-3 rounded-2xl border border-soft/20 p-3"
      onSubmit={(e) => {
        e.preventDefault()
        const fields = new FormData(e.currentTarget)
        const button = (e.nativeEvent as SubmitEvent).submitter
        if (button instanceof HTMLButtonElement && button.name === "operation") {
          fields.set("operation", button.value)
          if (button.value === "duplicate" && rows.some((row) => row.value === fields.get("value"))) {
            const time = e.currentTarget.elements.namedItem("value") as HTMLInputElement
            time.setCustomValidity("Choisissez une autre heure pour la copie.")
            time.reportValidity()
            time.setCustomValidity("")
            return
          }
        }
        apply(fields.has("enabled"), String(fields.get("value") ?? ""), i, fields)
      }}
    >
      <label className="flex items-center gap-3 break-all">
        <input name="enabled" type="checkbox" className="size-5 shrink-0" defaultChecked={enabled} />
        {label}
      </label>
      {list[i]?.canRename && (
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
      {list[i]?.canRepeat && <AlarmDays initial={list[i].repeat} />}
      <button className={primary}>Enregistrer</button>
      {(options?.canDuplicate || options?.canRemove) && (
        <details className="space-y-2">
          <summary className="cursor-pointer text-sm">Autres actions</summary>
          {options.canDuplicate && (
            <>
              <p className={note}>
                Choisissez une autre heure puis ajoutez une copie pour conserver l’original.
              </p>
              <button className={action} name="operation" value="duplicate">
                Ajouter une copie
              </button>
            </>
          )}
          {options.canRemove && (
            <button className={action} name="operation" value="remove" formNoValidate>
              Supprimer l’alarme
            </button>
          )}
        </details>
      )}
    </form>
  ))
}

function Settings({ run, id }: { run: Run; id: WatchModel["id"] }) {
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
        {Object.entries(settings)
          .filter(([k]) => id !== "D399" || k !== "dnd")
          .map(([k, label]) => (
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
          id={id}
          setting={setting}
          data={data}
          apply={(enabled, value, index, fields) => {
            let question = "Modifier ce réglage sur la montre ?"
            if (setting === "alarm") {
              const operation = fields?.get("operation")
              question =
                operation === "remove"
                  ? "Supprimer l’alarme nº " + (index + 1) + " et remplacer la liste sur la montre ?"
                  : operation === "duplicate"
                    ? "Ajouter une copie à " + value + " et remplacer la liste sur la montre ?"
                    : "Réécrire la liste des alarmes avec cette modification ?"
            }
            if (!confirm(question)) return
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

function Faces({ run, id }: { run: Run; id: WatchModel["id"] }) {
  const [faces, setFaces] = useState<Awaited<ReturnType<Session["faces"]>>>()
  return (
    <section className={group}>
      {id === "D399" && (
        <button
          className={action}
          onClick={() =>
            run(async (s) => {
              const { width, height } = await s.screenResolution()
              return `Résolution indiquée par la montre · ${width} × ${height} px`
            })
          }
        >
          Lire la résolution de l’écran
        </button>
      )}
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
      <RowTitle icon={ImagePlus}>Installer un cadran photo · Essai</RowTitle>
      <p className={note}>
        Vérifiez sur la montre qu’une place est libre. Certains cadrans installés séparément peuvent
        manquer dans la liste. Le fond est transmis par Bluetooth sans chiffrement applicatif des pixels.
        Choisissez une image non sensible. Gardez cette fenêtre visible.
      </p>
      <DialEditor
        model={watchModels.find((m) => m.id === "D398")}
        install={(full, thumb, style) => {
          if (
            confirm(
              "Vous confirmez avoir vérifié qu’une place est libre pour ajouter et activer ce cadran sur la Watch Pro 2 ? Transfert expérimental. Une coupure peut laisser un cadran incomplet.",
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
function Options({ run }: { run: Run }) {
  return (
    <details className={group}>
      <RowTitle icon={SlidersHorizontal}>Unités, suivi et objectifs</RowTitle>
      <HealthSensors run={run} />
      <p className={note}>Vérifiez les unités et les objectifs sur la montre après chaque envoi.</p>
      {Object.entries(choices).map(([id, [label, ...values]]) => (
        <div key={id} className="flex flex-wrap items-center justify-between gap-2">
          <span>{label}</span>
          <div className="flex flex-wrap gap-1">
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
function pendingMessage(s: Session) {
  if (s.timeSent)
    return "Heure envoyée. Le niveau de batterie reste indisponible. Vous pouvez relancer la lecture sans renvoyer l’heure."
  return s.firmwareVersion
    ? "La montre a transmis sa version. Le niveau de batterie reste indisponible."
    : "La montre n’a pas encore transmis son niveau de batterie."
}
export default function CmfPanel({
  deviceId,
  image,
  paired,
  expanded,
  autoOpen,
  automatic,
  policy,
  setPaired,
  healthRequest,
  dashboard,
  reportLevel,
  reportOpen,
  bluetoothLevel,
  audio,
  server,
  id,
}: {
  deviceId: string
  image?: string
  paired: boolean | null | undefined
  expanded: boolean
  autoOpen: boolean
  automatic: boolean
  policy: { paused: boolean; refreshBattery?: () => Promise<void> }
  setPaired: (value: boolean) => void
  healthRequest: number
  dashboard: HTMLDivElement | null
  reportLevel: (level?: number) => void
  reportOpen: (open: "saved" | "manual" | false) => void
  bluetoothLevel?: number
  audio: AudioDevice[]
  server: BluetoothRemoteGATTServer
  id: WatchModel["id"]
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const current = useRef<Session | null>(null)
  const [section, setSection] = useState<WatchSection>("Montre")
  const [test, setTest] = useState<"idle" | "sent" | "visible">("idle")
  const [music, setMusic] = useState(false)
  const [opened, setOpened] = useState(false)
  const [access, setAccess] = useState<"saved" | "pair" | "manual">()
  const active = access !== undefined
  const pairing = access === "pair"
  const [resume, setResume] = useState<false | "visible" | "history">(false)
  const [visible, setVisible] = useState(() => !document.hidden)
  const [battery, setBattery] = useState<Battery>()
  const controls = opened && !!current.current?.controlsAvailable
  const partial = opened && id === "D398" && !battery
  useEffect(() => {
    reportLevel(battery?.level)
    return () => reportLevel(undefined)
  }, [battery, reportLevel])
  useEffect(() => {
    reportOpen(opened && (access === "saved" ? "saved" : "manual"))
    return () => reportOpen(false)
  }, [opened, access, reportOpen])
  useEffect(() => {
    if (opened && healthRequest) dashboard?.scrollIntoView({ block: "start" })
  }, [opened, dashboard, healthRequest])
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState("")
  useEffect(() => {
    if (healthRequest) setSection("Santé")
  }, [healthRequest])
  function confirmMessage(visible: boolean) {
    setTest(current.current?.confirmMessageTest(visible) ?? "idle")
  }
  function stop(message = "Session fermée.") {
    if (inputRef.current) inputRef.current.value = ""
    current.current?.close()
    current.current = null
    setTest("idle")
    setMusic(false)
    setSection(healthRequest ? "Santé" : "Montre")
    setAccess(undefined)
    setOpened(false)
    setBattery(undefined)
    setBusy(false)
    setStatus(message)
  }
  // Hiding always drops health data and listeners. Only a saved session that was
  // active when hidden may be restored. An explicit stop or error stays closed.
  const visibility = useEffectEvent(() => {
    setVisible(!document.hidden)
    if (document.hidden && current.current) {
      setResume(access === "saved" && automatic && "visible")
      stop("Session fermée en arrière-plan.")
    }
  })
  useEffect(() => {
    const changed = () => visibility()
    document.addEventListener("visibilitychange", changed)
    return () => {
      document.removeEventListener("visibilitychange", changed)
      current.current?.close()
      current.current = null
    }
  }, [])
  useEffect(() => {
    if (access !== "manual") return
    const expiry = setTimeout(() => stop("Session expirée."), 15 * 60 * 1000)
    return () => clearTimeout(expiry)
  }, [access])
  // An idle check never interrupts a user action or causes a health fetch.
  const pendingCheck = useRef<Promise<void> | null>(null)
  const [unanswered, setUnanswered] = useState(false)
  useEffect(() => {
    const session = current.current
    if (!opened || !session || busy || music || access !== "saved") return
    const timer = window.setInterval(() => {
      if (document.hidden || current.current !== session || pendingCheck.current) return
      pendingCheck.current = session
        .checkLink()
        .then((responded) => {
          if (current.current === session) setUnanswered(!responded)
        })
        .catch(() => {})
        .finally(() => {
          pendingCheck.current = null
        })
    }, 60_000)
    return () => clearInterval(timer)
  }, [opened, busy, music, access])
  const run = async (job: (s: Session) => Promise<string>) => {
    const session = current.current
    if (!session || busy || document.hidden) return
    setBusy(true)
    setStatus("Échange avec la montre…")
    try {
      if (pendingCheck.current) await pendingCheck.current
      if (document.hidden || current.current !== session) return
      const message = await job(session)
      if (current.current === session) {
        setUnanswered(false)
        setStatus(message)
      }
    } catch (error) {
      if (current.current !== session) return
      const msg = error instanceof Error ? error.message : "Échange interrompu."
      if (!opened && !(error instanceof ClockCheckError)) stop(msg)
      else setStatus(msg)
    } finally {
      if (current.current === session) setBusy(false)
    }
  }
  const refreshBattery = useEffectEvent(async () => {
    if (!opened || music) return
    await run(async (s) => {
      const data = await s.refreshBattery()
      if (!data)
        return battery
          ? "La dernière lecture est conservée. Aucun nouveau niveau reçu."
          : pendingMessage(s)
      if (current.current === s) setBattery(data)
      return ""
    })
  })
  useEffect(() => {
    if (id !== "D398" || !opened) return
    policy.refreshBattery = () => refreshBattery()
    return () => {
      delete policy.refreshBattery
    }
  }, [policy, id, opened])
  function start(mode: "pair" | "saved" | "manual", recovering = false) {
    if (busy || document.hidden || current.current) return
    const session = new Session(
      server,
      id,
      (message, reason) => {
        if (current.current !== session) return
        stop(message)
        // A failed stream needs a fresh channel. Reopen once, without
        // repeating the transfer or replaying any user operation.
        if (
          reason === "history" &&
          mode !== "manual" &&
          automatic &&
          server.connected &&
          !document.hidden
        )
          setResume("history")
      },
      (level) => {
        if (current.current !== session) return
        setBattery(level)
        setUnanswered(false)
        setStatus((message) => (message === pendingMessage(session) ? "" : message))
      },
      bluetoothLevel,
    )
    current.current = session
    policy.paused = false
    setAccess(mode)
    run(async (s) => {
      let data: Battery | undefined
      if (mode === "pair") {
        data = await s.pair(
          deviceId,
          (message) => {
            if (current.current === s) setStatus(message)
          },
          () => {
            setPaired(true)
            if (current.current === s) {
              setAccess("saved")
              setStatus("Montre associée. Lecture de la batterie…")
            }
          },
        )
      } else {
        const field = inputRef.current
        let key: Bytes
        if (mode === "manual") {
          try {
            key = parseOwnerKey(field?.value ?? "")
          } finally {
            if (field) field.value = ""
          }
        } else {
          try {
            key = await loadPairing(deviceId)
          } catch {
            throw Error("Association locale inaccessible. Vérifiez le stockage du navigateur.")
          }
        }
        try {
          if (current.current !== s) return ""
          data = await s.open(key)
        } finally {
          key.fill(0)
        }
      }
      if (current.current === s) {
        setOpened(true)
        setBattery(data)
      }
      if (recovering) return "Session rétablie. La synchronisation interrompue n’a pas été relancée."
      if (!data && s.controlsAvailable) return ""
      if (!data) return pendingMessage(s)
      return mode === "pair" ? "Montre associée à ce navigateur." : ""
    })
  }
  const startSaved = useEffectEvent(() => {
    if (automatic && paired && id === "D398" && server.connected && !document.hidden)
      start("saved", resume === "history")
  })
  useEffect(() => {
    if (autoOpen) setResume("visible")
  }, [autoOpen])
  useEffect(() => {
    if (!resume || !visible || busy) return
    setResume(false)
    startSaved()
  }, [resume, visible, busy])
  async function forget() {
    if (
      active ||
      busy ||
      !confirm(
        "Effacer l’association de ce navigateur ? Vous pourriez devoir jumeler la montre à nouveau. Rien ne sera effacé sur la montre.",
      )
    )
      return
    setBusy(true)
    try {
      await forgetPairing(deviceId)
      setPaired(false)
      setStatus("Association locale effacée.")
    } catch {
      setStatus("Impossible de supprimer l’association locale.")
    } finally {
      setBusy(false)
    }
  }
  const manual = (
    <div className="space-y-3">
      <p className={note}>
        Une session avec clé manuelle se ferme après 15 minutes ou dès que vous repliez ce panneau.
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
      <button className={primary} onClick={() => start("manual")}>
        Ouvrir la session CMF
      </button>
    </div>
  )
  return (
    <div className="mt-4 space-y-4 text-sm accent-accent">
      {active ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[.12em] text-soft">
              <span
                className={
                  partial
                    ? "size-1.5 rounded-full bg-amber-500"
                    : opened
                      ? "size-1.5 rounded-full bg-emerald-500"
                      : "size-1.5 rounded-full bg-accent motion-safe:animate-pulse"
                }
              />
              {id} ·{" "}
              {pairing
                ? "Jumelage"
                : partial
                  ? "Accès partiel"
                  : opened
                    ? "Session ouverte"
                    : "Ouverture"}
            </div>
            {partial && <p className="mt-1 text-xs">Batterie non confirmée</p>}
            {battery && (
              <p className="mt-1 flex items-center gap-1.5 text-xs tabular-nums">
                {battery.charging ? (
                  <BatteryCharging size={16} aria-hidden="true" />
                ) : battery.level < 20 ? (
                  <BatteryLow size={16} className="text-accent" aria-hidden="true" />
                ) : battery.level > 75 ? (
                  <BatteryFull size={16} aria-hidden="true" />
                ) : (
                  <BatteryMedium size={16} aria-hidden="true" />
                )}
                Batterie CMF · {battery.level} % {battery.charging && "· en charge"}
              </p>
            )}
          </div>
          <button
            className="flex min-h-11 items-center gap-2 rounded-full bg-tile px-3 text-xs font-medium hover:brightness-110"
            onClick={() => {
              policy.paused = true
              stop(
                pairing
                  ? "Demande interrompue. Refusez toute demande encore affichée sur la montre."
                  : undefined,
              )
            }}
          >
            <Power size={15} aria-hidden="true" />
            {pairing ? "Annuler le jumelage" : busy ? "Interrompre et fermer" : "Fermer la session"}
          </button>
        </div>
      ) : (
        <div className="space-y-2">
          <h3 className="font-medium">
            {section === "Santé" ? "Accéder à mes mesures" : "Connexion à la montre"}
          </h3>
          <p className={note}>
            {id === "D398"
              ? "Une session enregistrée reste ouverte quand vous repliez les réglages. Masquer l’application suspend la session."
              : "Masquer la page ou fermer ce panneau met fin à la session."}
          </p>
        </div>
      )}
      {opened && id === "D398" && !music && (
        <details className="text-xs leading-relaxed text-soft">
          <summary className="cursor-pointer py-1">
            {current.current?.firmwareVersion && <>Firmware {current.current.firmwareVersion} · </>}
            Icône téléphone rouge ?
          </summary>
          <p className="mt-1">
            La montre répond en Bluetooth. Elle peut encore attendre la fin de la synchronisation.
            L’application web ne peut pas vérifier l’état de cette icône.
          </p>
        </details>
      )}
      {opened && unanswered && !busy && (
        <p className={note}>La montre n’a pas répondu au dernier contrôle de liaison.</p>
      )}
      {status && (
        <div
          role="status"
          className="sticky top-2 z-10 flex items-center gap-3 rounded-2xl bg-tile px-4 py-3 text-xs leading-relaxed shadow-sm"
        >
          {pairing && <img src={image} className="size-14 shrink-0 object-contain" alt="" />}
          <span className={pairing ? "text-sm font-medium" : ""}>{status}</span>
        </div>
      )}
      {expanded && opened && current.current?.supportsFinder && (controls || id === "D398") && (
        <CmfFinder session={current.current} show={(!controls || section === "Montre") && !music} />
      )}
      {music && current.current && (
        <CmfPlayer
          session={current.current}
          dismiss={!expanded || section === "Santé"}
          exit={() => setMusic(false)}
        />
      )}
      <fieldset hidden={music} disabled={busy} className="group min-w-0 space-y-4 disabled:opacity-60">
        {expanded && opened && !battery && !busy && (
          <CmfSync
            id={id}
            compact={controls}
            sent={!!current.current?.timeSent}
            retry={() =>
              run(async (s) => {
                const data = await s.readStartup()
                if (!data) return pendingMessage(s)
                if (current.current === s) setBattery(data)
                return ""
              })
            }
            sync={(value, start) =>
              run(async (s) => {
                const data = await s.syncClock(value, start, true)
                if (!data) return pendingMessage(s)
                if (current.current === s) setBattery(data)
                return "Batterie reçue après la mise à l’heure."
              })
            }
          />
        )}
        {!active ? (
          <div className="space-y-3">
            {id === "D398" ? (
              <>
                {paired === undefined ? (
                  <p>Vérification de l’association…</p>
                ) : paired === null ? (
                  <p role="status">
                    Stockage local inaccessible. Autorisez les données du site, puis reconnectez la
                    montre. Vous pouvez aussi utiliser une clé existante.
                  </p>
                ) : paired ? (
                  <>
                    <button className={primary} onClick={() => start("saved")}>
                      Ouvrir ma session
                    </button>
                    <button className="pill w-full text-soft" onClick={forget}>
                      Oublier sur cet appareil
                    </button>
                  </>
                ) : (
                  <section className="space-y-3 rounded-3xl bg-tile p-4">
                    <div className="flex items-center gap-3">
                      <img src={image} className="size-14 shrink-0 object-contain" alt="" />
                      <div>
                        <p className="font-medium">Jumeler ma Watch Pro 2</p>
                        <p className={note}>Premier jumelage · Expérimental</p>
                      </div>
                    </div>
                    <p className="leading-relaxed">
                      Laissez la montre sur son écran d’association. Envoyez la demande, puis confirmez
                      au poignet.
                    </p>
                    <p className={note}>
                      <strong className="font-medium text-ink">
                        Ce jumelage peut remplacer le lien avec Nothing X.
                      </strong>{" "}
                      L’accès sera chiffré et mémorisé dans ce navigateur. Utilisez votre appareil
                      personnel.
                    </p>
                    <button className={primary} onClick={() => start("pair")}>
                      Envoyer la demande
                    </button>
                  </section>
                )}
                <details className="rounded-2xl bg-tile px-4 py-3">
                  <summary className="cursor-pointer">Utiliser une clé existante</summary>
                  <div className="pt-3">{manual}</div>
                </details>
              </>
            ) : (
              <>
                <p>
                  Cette montre nécessite une clé d’association CMF existante pour accéder à ses données
                  privées.
                </p>
                {manual}
              </>
            )}
          </div>
        ) : controls ? (
          <>
            <WatchNav
              section={section}
              screen={id !== "D395"}
              select={(next) => {
                setSection(next)
                setStatus("")
              }}
            />
            {expanded && test === "visible" && (
              <div hidden={section !== "Montre"}>
                <CmfAlerts audio={audio} busy={busy || music} run={run} />
              </div>
            )}
            {section === "Montre" && (
              <>
                <div className="grid gap-2 grid-cols-3">
                  <button className={shortcut} onClick={() => setMusic(true)}>
                    <Music2 size={20} aria-hidden="true" />
                    Lecteur musical
                  </button>
                  <button
                    className={shortcut}
                    onClick={() => {
                      if (confirm("Faire sonner ou vibrer la montre ?")) run((s) => s.find())
                    }}
                  >
                    <BellRing size={20} aria-hidden="true" />
                    Faire sonner
                  </button>
                  <button
                    className={shortcut}
                    onClick={() =>
                      run(async (s) => {
                        setTest("idle")
                        const result = await s.notify()
                        if (current.current === s) setTest("sent")
                        return result
                      })
                    }
                  >
                    <BellDot size={20} aria-hidden="true" />
                    Notification de test
                  </button>
                </div>
                {test === "sent" && (
                  <div className="space-y-2 rounded-2xl bg-tile p-4">
                    <p>La montre affiche « Test Bluetooth » ?</p>
                    <div className="flex flex-wrap gap-2">
                      <button className={primary} onClick={() => confirmMessage(true)}>
                        Oui, reçu
                      </button>
                      <button className="pill bg-page" onClick={() => confirmMessage(false)}>
                        Non
                      </button>
                    </div>
                  </div>
                )}
                {test === "visible" && <p className={note}>Messages disponibles dans Outils.</p>}
                <Settings run={run} id={id} />
                {id === "D399" && (
                  <>
                    <Planner section="crown" run={run} />
                    <Planner section="quick" run={run} />
                    <Planner section="rotate" run={run} />
                    <Planner section="shake" run={run} />
                    <Planner section="quiet" run={run} />
                  </>
                )}
                <Options run={run} />
              </>
            )}
            {section === "Écran" && id !== "D395" && (
              <>
                <Faces run={run} id={id} />
                {id === "D398" && <Photo run={run} />}
                <Planner section="screens" run={run} readOnly={id === "D399"} />
              </>
            )}
            {section === "Outils" && (
              <div className="space-y-2">
                {id !== "D395" && (
                  <>
                    <Planner section="clocks" run={run} />
                    <Planner section="tasks" run={run} />
                  </>
                )}
                <CmfWeather run={run} id={id} />
                <Personal run={run} id={id} tested={test === "visible"} />
              </div>
            )}
          </>
        ) : null}
        {/* A transfer may consume records. Keep results mounted when a late battery arrives. */}
        {opened && (controls || id === "D398") && (
          <div hidden={controls && section !== "Santé"}>
            <Measurements
              run={run}
              id={id}
              visible={section === "Santé"}
              dashboard={music ? null : dashboard}
              busy={busy}
              limited={!controls}
              session={current.current}
            />
          </div>
        )}
        {controls && section === "Santé" && id !== "D395" && (
          <>
            <Planner section="sleep" run={run} />
            <Planner section="cycle" run={run} />
          </>
        )}
        {controls && (
          <p className="text-center font-mono text-[10px] uppercase tracking-widest text-soft">
            {access === "saved" ? "Session locale · Au premier plan" : "Session locale · 15 min max."}
          </p>
        )}
        {id !== "D395" && (
          <div hidden={active ? !controls || section !== "Outils" : section === "Santé"}>
            <CmfCalendar connected={controls} run={run} />
          </div>
        )}
      </fieldset>
    </div>
  )
}
