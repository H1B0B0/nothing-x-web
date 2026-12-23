import { useState, useRef } from "react"
import { FileUp } from "lucide-react"
import { parseTcx, parseWorkout } from "../device/workout"
import { records, recordNames, type RecordKind } from "../device/watchData"
import { Select } from "./Controls"

type Result = ReturnType<typeof records | typeof parseWorkout | typeof parseTcx>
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
    rows.push(
      ["Pas", format(r.steps)],
      ["Distance", dist(r.metres)],
      ["Énergie", format(r.kcal, 1) + " kcal"],
    )
  } else if (r.kind === "sleep") {
    rows.push(["Sommeil total", duration(r.totals[0] + r.totals[1] + r.totals[2])])
    r.totals.forEach((v, i) => rows.push([["Profond", "Léger", "Paradoxal", "Éveil"][i], duration(v)]))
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
        {"metres" in r && (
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
      ) : (
        <p className="text-xs text-soft">
          {date(r.start)} · {date(r.end)}
        </p>
      )}
      <dl className="divide-y divide-soft/15">
        {rows.map(([k, v]) => (
          <div key={k} className="row py-2">
            <dt className="text-soft">{k}</dt>
            <dd className="font-mono">{v}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

export default function Activity({ d398 = false }: { d398?: boolean }) {
  const [kind, select] = useState<RecordKind | "gpx" | "tcx">("gpx")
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
      else set(records(kind, new DataView(await file.arrayBuffer())))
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
          {d398 &&
            Object.entries(recordNames).map(([id, name]) => (
              <option key={id} value={id}>
                D398 · {name}
              </option>
            ))}
        </Select>
      </label>
      <p className="text-xs leading-relaxed text-soft">
        {kind === "gpx"
          ? "Ouvrez une trace GPX de 4 Mo maximum, par exemple une sortie exportée de Strava."
          : kind === "tcx"
            ? "Ouvrez une séance TCX de 4 Mo maximum avec des relevés de pouls horodatés. Le GPS est facultatif."
            : "Watch Pro 2 uniquement · Enregistrements binaires déjà décodés, sans en-tête, 500 Ko maximum. Sélectionnez le bon type de mesure, car plusieurs formats se ressemblent."}{" "}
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
