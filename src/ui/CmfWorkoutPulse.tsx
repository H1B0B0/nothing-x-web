import { useEffect, useRef, useState } from "react"
import { PulseChart, type PulseSample } from "./PulseChart"
import { HeartPulse } from "lucide-react"
import type { WorkoutSnapshot } from "../device/cmf/measurements"
import type { Run } from "./CmfPanel"

type Sample = WorkoutSnapshot & { received: Date }

function WorkoutReadings({ run }: { run: Run }) {
  const [series, setSeries] = useState<PulseSample[]>([])
  const [sample, setSample] = useState<Sample>()
  const [listening, setListening] = useState(false)
  const [expired, setExpired] = useState(false)
  const release = useRef<() => void>(undefined)
  useEffect(() => () => release.current?.(), [])
  useEffect(() => {
    if (!sample) return
    const timeout = window.setTimeout(() => {
      setSample(undefined)
      setExpired(true)
      setSeries([])
    }, 10000)
    return () => clearTimeout(timeout)
  }, [sample])

  function show(value?: WorkoutSnapshot) {
    setExpired(false)
    const received = new Date()
    const bpm = value?.bpm
    setSeries((previous) => (bpm ? [...previous.slice(-59), { time: +received / 1000, bpm }] : []))
    setSample(value && { ...value, received })
  }

  function toggle() {
    show()
    if (listening) {
      release.current?.()
      release.current = undefined
      setListening(false)
      return
    }
    run(async (session) => {
      release.current = session.listenWorkout(show)
      setListening(true)
      return ""
    })
  }
  return (
    <div className="space-y-3">
      <p className="text-xs leading-relaxed text-soft">
        Démarrez une séance sur la montre. Si elle partage ses données, vous pouvez les suivre ici sans
        activer le GPS du téléphone. La séance reste pilotée depuis la montre.
      </p>
      <div className="rounded-2xl bg-tile p-4 tabular-nums">
        <div className="flex items-center gap-3">
          <HeartPulse size={23} className={sample?.bpm ? "text-accent" : "text-soft"} aria-hidden />
          <span className="text-2xl font-medium">{sample?.bpm ?? "—"} bpm</span>
        </div>
        <p className="mt-1 text-xs text-soft" role="status">
          {sample ? (
            sample.bpm ? (
              <>
                Reçu le{" "}
                <time dateTime={sample.received.toISOString()}>
                  {sample.received.toLocaleString("fr-FR", { dateStyle: "medium", timeStyle: "medium" })}
                </time>
              </>
            ) : (
              "Pas encore de mesure du pouls."
            )
          ) : expired ? (
            "Aucune mesure récente."
          ) : listening ? (
            "En attente de la montre…"
          ) : (
            "Aucune lecture en cours."
          )}
        </p>
        {listening && <PulseChart samples={series} live />}
        {sample && (
          <dl className="mt-3 grid grid-cols-3 gap-1 border-t border-soft/15 pt-3">
            {(
              [
                ["Pas", sample.steps],
                ["Mètres", sample.metres],
                ["kcal", sample.kcal],
              ] as const
            ).map(([label, value]) => (
              <div key={label}>
                <dt className="text-xs text-soft">{label}</dt>
                <dd className="font-medium">{value?.toLocaleString("fr-FR") ?? "—"}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
      <button className="pill w-full bg-ink text-page" onClick={toggle}>
        {listening ? "Arrêter l’écoute" : "Suivre la séance"}
      </button>
      {!listening && (
        <button
          className="pill w-full bg-tile"
          onClick={() =>
            run(async (session) => {
              show()
              const value = await session.workoutSnapshot()
              show(value)
              return value.bpm ? "Pouls reçu de la montre." : "Pouls indisponible."
            })
          }
        >
          Lire le pouls de la séance
        </button>
      )}
      <p className="text-xs leading-relaxed text-soft">
        Le suivi écoute les données envoyées par la montre. La lecture ponctuelle demande un relevé. Les
        valeurs disparaissent après 10 s sans nouvelle mesure.
      </p>
    </div>
  )
}

export function WorkoutPulse({ run }: { run: Run }) {
  const [open, setOpen] = useState(false)
  return (
    <details className="space-y-2" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary className="cursor-pointer py-2">Pouls en séance · Expérimental</summary>
      {open && <WorkoutReadings run={run} />}
    </details>
  )
}
