import { CompatibilityLink } from "./CompatibilityLink"
import { useState, useEffect } from "react"
import { checkList, type Outcomes } from "../device/diagnostics"
import type { Device } from "../device/useDevice"

export function Diagnostics({ device: d }: { device: Device }) {
  const session = d.active!.session
  const [results, setResults] = useState<Outcomes>()
  const [running, setRunning] = useState(false)
  const [message, setMessage] = useState("")
  const list = checkList(d.model, d.state)
  const rows = list.map(({ code, label }) => ({
    code,
    label,
    status: results?.get(code) ?? (running ? "En attente" : "Non observé"),
  }))
  useEffect(() => {
    if (!running) return
    const end = window.setTimeout(() => setRunning(false), 5000)
    session.observe = (code, status) => setResults((last) => new Map(last).set(code, status))
    session.refresh()
    return () => {
      clearTimeout(end)
      session.observe = undefined
    }
  }, [session, running])
  async function copy() {
    const report = [
      "Nothing X Web · " + d.model,
      ...rows.map(
        ({ code, label, status }) => code.toString(16).toUpperCase() + " · " + label + " · " + status,
      ),
    ]
    try {
      await navigator.clipboard.writeText(report.join("\n"))
      setMessage("Bilan copié sans adresse, nom personnel ou valeur des réglages.")
    } catch {
      setMessage("Copie indisponible dans ce navigateur.")
    }
  }
  return (
    <details
      className="rounded-3xl bg-tile px-5 py-4 text-sm"
      onToggle={(e) => {
        if (!e.currentTarget.open) {
          setRunning(false)
          setResults(undefined)
          setMessage("")
        }
      }}
    >
      <summary className="cursor-pointer font-medium">Diagnostic audio</summary>
      <p className="my-3 text-xs leading-relaxed text-soft">
        Vérifiez pendant 5 secondes les réponses aux demandes de lecture. Aucun son ni changement de
        réglage. Une absence de réponse ne suffit pas à conclure à une panne.
      </p>
      <button
        className="pill w-full bg-page"
        onClick={() => {
          setMessage("")
          setResults(new Map())
          setRunning(true)
        }}
        disabled={running}
      >
        {running ? "Vérification en cours…" : "Vérifier les réponses"}
      </button>
      {results && (
        <>
          <p className="my-3 font-medium" role="status">
            {rows.filter((r) => r.status === "Reçu").length} / {rows.length} lectures reconnues
          </p>
          <dl className="divide-y divide-soft/15">
            {rows.map(({ code, label, status }) => (
              <div className="row py-2 text-xs" key={code}>
                <dt>{label}</dt>
                <dd className={status === "Reçu" ? "" : "text-soft"}>{status}</dd>
              </div>
            ))}
          </dl>
          {!running && (
            <button className="pill mt-3 w-full bg-page" onClick={copy}>
              Copier le bilan audio
            </button>
          )}
          {!running && <CompatibilityLink />}
          {message && (
            <p className="mt-2 text-xs text-soft" role="status">
              {message}
            </p>
          )}
        </>
      )}
    </details>
  )
}
