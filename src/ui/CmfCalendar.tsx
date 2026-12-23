import { useEffect, useRef, useState } from "react"
import { CalendarDays, Download } from "lucide-react"
import {
  calendarEvents,
  newEvents,
  calendarFile,
  maxCalendarSize,
  type Appointment,
} from "../device/cmf/calendar"
import { tasks, type Task } from "../device/cmf/planner"
import type { Bytes } from "../device/cmf/frames"
import type { Run } from "./CmfPanel"
import { RowTitle } from "./CmfNavigation"

const note = "text-xs leading-relaxed text-soft"
export function ExportReminders({ entries }: { entries: Task[] }) {
  const file = calendarFile(entries)
  if (!file) return null
  return (
    <div className="space-y-1">
      <button
        className="pill flex items-center gap-2 bg-tile"
        onClick={() => {
          const a = document.createElement("a")
          a.href = URL.createObjectURL(new Blob([file], { type: "text/calendar;charset=utf-8" }))
          a.download = "CMF-rappels.ics"
          a.click()
          setTimeout(() => URL.revokeObjectURL(a.href), 30000)
        }}
      >
        <Download size={15} />
        Exporter vers l’agenda
      </button>
      <p className={note}>Fichier .ics des rappels ponctuels actifs à venir, sans alarme.</p>
    </div>
  )
}

export function CmfCalendar({ connected, run }: { connected: boolean; run: Run }) {
  const [agenda, setAgenda] = useState<ReturnType<typeof calendarEvents>>()
  const [record, setRecord] = useState<Bytes>()
  const [chosen, setChosen] = useState<Appointment[]>([])
  const [error, setError] = useState("")
  const epoch = useRef(0)
  function clear() {
    epoch.current++
    setRecord(undefined)
    setAgenda(undefined)
    setError("")
    setChosen([])
  }
  useEffect(() => {
    if (!connected) clear()
  }, [connected])
  async function load(file: File) {
    clear()
    const token = epoch.current
    try {
      if (file.size > maxCalendarSize) throw Error()
      const raw = await file.arrayBuffer()
      if (token !== epoch.current) return
      const events = calendarEvents(new TextDecoder("utf-8", { fatal: true }).decode(raw))
      setAgenda(events)
    } catch {
      if (token === epoch.current)
        setError("Calendrier illisible. Choisissez un fichier .ics UTF-8 de 1 Mo maximum.")
    }
  }
  const stored = record ? tasks(record) : []
  const events = newEvents(agenda?.upcoming ?? [], stored)
  const remaining = 40 - stored.length
  return (
    <details
      className="space-y-3 border-t border-soft/15 pt-3"
      onToggle={(e) => {
        if (!e.currentTarget.open) clear()
      }}
    >
      <RowTitle icon={CalendarDays}>Importer un calendrier</RowTitle>
      <p className={note}>
        Ajoutez des rendez-vous comme rappels ponctuels. Seuls le titre et l’heure de début des éléments
        cochés seront envoyés. Les modifications de l’agenda ne sont pas synchronisées.
      </p>
      <input
        type="file"
        accept=".ics,text/calendar"
        aria-label="Fichier calendrier"
        className="w-full min-w-0 text-xs text-soft file:mr-2 file:rounded-full file:bg-tile file:px-4 file:py-3 file:text-ink"
        onChange={(e) => {
          const file = e.target.files?.[0]
          e.target.value = ""
          if (file) void load(file)
        }}
      />
      {error && <p role="alert">{error}</p>}
      {agenda && (
        <>
          <p className={note}>
            {events.length} à venir · {agenda.skipped} ignoré(s) ·{" "}
            {agenda.upcoming.length - events.length} déjà présent(s). Les journées entières, répétitions
            et heures ambiguës sont exclues. Maximum 100 rendez-vous.
          </p>
          {!connected && <p>Ouvrez la session, puis allez dans Outils pour comparer vos rappels.</p>}
          {connected && !record && events.length > 0 && (
            <button
              className="pill bg-tile"
              onClick={() => {
                const token = epoch.current
                run(async (s) => {
                  const b = await s.planner("tasks")
                  if (token === epoch.current) setRecord(b)
                  return "Rappels comparés. Aucun envoi."
                })
              }}
            >
              Comparer aux rappels
            </button>
          )}
          {record && (
            <>
              <div className="max-h-64 space-y-1 overflow-y-auto rounded-2xl bg-tile p-2">
                {events.map((event, i) => (
                  <label key={i} className="flex items-center gap-3 p-2">
                    <input
                      type="checkbox"
                      checked={chosen.includes(event)}
                      disabled={!chosen.includes(event) && chosen.length >= remaining}
                      onChange={(e) =>
                        setChosen(
                          e.target.checked ? [...chosen, event] : chosen.filter((row) => row !== event),
                        )
                      }
                    />
                    <span className="min-w-0 [overflow-wrap:anywhere]">
                      {event.title}
                      <span className="mt-1 block text-xs text-soft">
                        {new Date(event.at * 1000).toLocaleString("fr-FR", {
                          dateStyle: "medium",
                          timeStyle: "short",
                        })}
                      </span>
                    </span>
                  </label>
                ))}
                {!events.length && <p className="p-2">Aucun nouveau rappel à ajouter.</p>}
              </div>
              <p className={note}>{remaining} place(s) restante(s) · heure locale</p>
              <button
                className="pill w-full bg-ink text-page"
                disabled={!chosen.length}
                onClick={() => {
                  if (
                    !confirm("Ajouter les " + chosen.length + " rappels sélectionnés sur cette montre ?")
                  )
                    return
                  const token = epoch.current
                  run(async (s) => {
                    setChosen([])
                    setRecord(undefined)
                    const b = await s.editPlanner(record, { kind: "tasks", events: chosen })
                    if (token === epoch.current) setRecord(b)
                    return "Rappels ajoutés et vérifiés sur la montre."
                  })
                }}
              >
                Ajouter la sélection ({chosen.length})
              </button>
            </>
          )}
          <button className="pill bg-tile" onClick={clear}>
            Fermer le calendrier
          </button>
        </>
      )}
    </details>
  )
}
