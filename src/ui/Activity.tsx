import { useState, useRef } from "react"
import { FileUp } from "lucide-react"
import { parseTcx, parseWorkout } from "../device/workout"
import { recordNames, type RecordKind } from "../device/watchData"
import { watchModels, type WatchModel } from "../device/watchModels"
import { localRecords } from "../device/cmf/localActivity"
import { Select } from "./Controls"
import { SleepTimeline } from "./SleepTimeline"

type Result = ReturnType<typeof localRecords | typeof parseWorkout | typeof parseTcx>
const tcxTitle = "Pouls · Séance TCX"
const format = (n: number, digits = 0) => n.toLocaleString("fr-FR", { maximumFractionDigits: digits })
const duration = (seconds: number) =>
  [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, Math.floor(seconds) % 60]
    .map((n) => String(n).padStart(2, "0"))
    .join(":")
const date = (ts: number) =>
  new Date(ts * 1000).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" })
function Report({ result: r }: { result: Result }) {
  const [miles, setMiles] = useState(false)
  const [day, chooseDay] = useState(0)
  const snapshot = "days" in r ? (r.days[day] ?? r.days[0]) : undefined
  const dist = (m: number) => format(m / (miles ? 1609.344 : 1000), 2) + (miles ? " mi" : " km")
  const rows: [string, string][] = []
  if ("route" in r) {
    rows.push(["Distance", dist(r.metres)], ["Points", format(r.count)])
    if (r.seconds)
      rows.push(
        ["Temps enregistré", duration(r.seconds)],
        ["Vitesse moyenne", dist((r.metres * 3600) / r.seconds) + "/h"],
      )
    if (r.climb !== undefined) rows.push(["Dénivelé positif brut", format(r.climb) + " m"])
    if (r.average) rows.push(["Pouls moyen", r.average + " bpm"])
  } else if (r.kind === "tcx") {
    rows.push(
      ["Mesures", format(r.count)],
      ["Minimum", r.min + " bpm"],
      ["Moyenne", format(r.average, 1) + " bpm"],
      ["Maximum", r.max + " bpm"],
    )
  } else if (r.kind === "activity") {
    if (!snapshot) return null
    rows.push(["Pas", format(snapshot.steps)])
    if (snapshot.metres !== undefined) rows.push(["Distance", dist(snapshot.metres)])
    if (snapshot.kcal !== undefined) rows.push(["Énergie active", format(snapshot.kcal, 1) + " kcal"])
    if (snapshot.total !== undefined) rows.push(["Énergie totale", format(snapshot.total, 1) + " kcal"])
    if (snapshot.standing !== undefined) rows.push(["Compteur debout", format(snapshot.standing)])
  } else if (r.kind === "sleep") {
    return (
      <section className="space-y-2 rounded-2xl bg-page p-4">
        <h3 className="font-medium">Sommeil</h3>
        <SleepTimeline session={r} key={r.start} />
      </section>
    )
  } else {
    const unit = r.kind === "oxygen" ? " %" : r.kind === "stress" ? "" : " bpm"
    rows.push(
      ["Mesures", format(r.values.length)],
      ["Minimum", r.values.reduce((a, b) => Math.min(a, b)) + unit],
      ["Moyenne", format(r.average, 1) + unit],
      ["Maximum", r.values.reduce((a, b) => Math.max(a, b)) + unit],
    )
  }
  return (
    <section className="space-y-3 rounded-2xl bg-page p-4">
      <div className="row">
        <h3 className="font-medium">
          {"route" in r ? "Parcours GPX" : r.kind === "tcx" ? tcxTitle : recordNames[r.kind]}
        </h3>
        {("route" in r || snapshot?.metres !== undefined) && (
          <button className="rounded-full bg-tile px-3 py-2 text-xs" onClick={() => setMiles(!miles)}>
            {miles ? "Afficher en km" : "Afficher en miles"}
          </button>
        )}
      </div>
      {"route" in r ? (
        <div className="relative isolate overflow-hidden rounded-xl bg-tile">
          <div className="dots absolute inset-0 -z-10" aria-hidden="true" />
          <svg viewBox="0 0 300 160" className="w-full" role="img" aria-label="Tracé du parcours">
            <path
              d={r.route}
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>
      ) : r.kind === "tcx" ? (
        <div>
          <p className="text-xs text-soft">Dernier relevé</p>
          <p className="text-2xl font-medium">{r.last} bpm</p>
          <time className="text-xs text-soft" dateTime={new Date(r.end).toISOString()}>
            {new Date(r.end).toLocaleString("fr-FR", { dateStyle: "medium", timeStyle: "medium" })}
          </time>
        </div>
      ) : r.kind === "activity" && snapshot ? (
        <>
          {r.days.length > 1 && (
            <label className="block space-y-1">
              <span className="text-xs text-soft">Jour du bilan</span>
              <Select value={day} onChange={(e) => chooseDay(Number(e.target.value))}>
                {r.days.map(({ start }, i) => (
                  <option value={i} key={start}>
                    {new Date(start * 1000).toLocaleDateString("fr-FR", { dateStyle: "medium" })}
                  </option>
                ))}
              </Select>
            </label>
          )}
          <p className="text-xs text-soft">Dernier relevé du jour · {date(snapshot.start)}</p>
        </>
      ) : (
        r.kind !== "activity" && (
          <p className="text-xs text-soft">
            {date(r.start)} · {date(r.end)}
          </p>
        )
      )}
      <dl className="divide-y divide-soft/15">
        {rows.map(([k, v]) => (
          <div key={k} className="row flex-wrap gap-1 py-2">
            <dt className="text-soft">{k}</dt>
            <dd className="font-mono">{v}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

export default function Activity({ model }: { model?: WatchModel }) {
  const [kind, select] = useState<RecordKind | "gpx" | "tcx">("gpx")
  const [profile, choose] = useState<WatchModel["id"]>("D398")
  const id = model?.id ?? profile
  const xml = kind === "gpx" || kind === "tcx"
  const [result, set] = useState<Result>()
  const [error, warn] = useState(false)
  const [busy, wait] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  async function load(file: File) {
    wait(true)
    set(undefined)
    warn(false)
    try {
      if (file.size > (xml ? 4194304 : 512000)) throw Error()
      if (kind === "gpx") set(parseWorkout(await file.text()))
      else if (kind === "tcx") set(parseTcx(await file.text()))
      else set(localRecords(id, kind, new DataView(await file.arrayBuffer())))
    } catch {
      warn(true)
    } finally {
      wait(false)
    }
  }
  return (
    <fieldset className="mt-4 min-w-0 space-y-3 text-sm" disabled={busy}>
      <label className="block space-y-2">
        <span>Format du fichier</span>
        <Select
          value={kind}
          onChange={(e) => {
            select(e.target.value as typeof kind)
            set(undefined)
            warn(false)
          }}
        >
          <option value="gpx">Parcours GPX</option>
          <option value="tcx">{tcxTitle}</option>
          <optgroup label="Données CMF décodées">
            {Object.entries(recordNames).map(([key, name]) => (
              <option key={key} value={key}>
                {name}
              </option>
            ))}
          </optgroup>
        </Select>
      </label>
      {!xml && !model && (
        <label className="block space-y-2">
          <span>Montre d’origine</span>
          <Select
            value={profile}
            onChange={(e) => {
              choose(e.target.value as WatchModel["id"])
              set(undefined)
              warn(false)
            }}
          >
            {watchModels.map((watch) => (
              <option key={watch.id} value={watch.id}>
                {watch.name.replace(/^CMF /, "")} · {watch.id}
              </option>
            ))}
          </Select>
        </label>
      )}
      <p className="text-xs leading-relaxed text-soft">
        {kind === "gpx"
          ? "Ouvrez une trace GPX de 4 Mo maximum, par exemple une sortie exportée de Strava."
          : kind === "tcx"
            ? "Ouvrez une séance TCX de 4 Mo maximum avec des relevés de pouls horodatés. Le GPS est facultatif."
            : `${model?.name ?? id} · Fichier binaire déjà décodé, sans en-tête, 500 Ko maximum. Vérifiez le type de mesure avant l’ouverture.`}{" "}
        Lecture locale sans synchronisation. Utilisez « Effacer le bilan » pour retirer les résultats.
      </p>
      {result && <Report result={result} key={kind} />}
      <input
        ref={input}
        hidden
        type="file"
        aria-label="Fichier d’activité"
        accept={xml ? "." + kind : ".bin,.dat"}
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ""
          if (f) void load(f)
        }}
      />
      <button
        className="pill flex w-full items-center justify-center gap-2 bg-ink text-page"
        onClick={() => input.current?.click()}
      >
        <FileUp size={16} />
        {busy ? "Lecture…" : xml ? "Ouvrir un " + kind.toUpperCase() : "Ouvrir des mesures"}
      </button>
      {error && <p role="alert">Fichier trop volumineux, incomplet ou incompatible avec ce format.</p>}
      {result && (
        <button className="w-full py-2 text-soft" onClick={() => set(undefined)}>
          Effacer le bilan
        </button>
      )}
    </fieldset>
  )
}
