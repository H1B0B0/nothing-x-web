import { RowTitle } from "./CmfNavigation"
import { Radio } from "lucide-react"
import { useState } from "react"
import { inspectChannels } from "../device/watchChannels"
import type { WatchInfo } from "../device/useWatches"

export function WatchChannels({ watch }: { watch: WatchInfo }) {
  const [report, setReport] = useState<Awaited<ReturnType<typeof inspectChannels>>>()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState("")
  async function inspect() {
    const server = watch.source.gatt
    if (!server?.connected) {
      setMessage("Reconnectez la montre puis réessayez.")
      return
    }
    setMessage("")
    setBusy(true)
    setReport(undefined)
    const signal = AbortSignal.timeout(10000)
    try {
      const result = await Promise.race([
        inspectChannels(server, signal),
        new Promise<never>((_, reject) =>
          signal.addEventListener("abort", () => reject(signal.reason), { once: true }),
        ),
      ])
      setReport(result)
    } catch {
      setMessage("La montre ne répond pas. Réveillez-la puis réessayez.")
    } finally {
      setBusy(false)
    }
  }
  async function copy() {
    if (!report) return
    const text = [
      "Nothing X Web · " + (watch.model?.id ?? "CMF"),
      ...report.map((c) => c.label + " " + c.code + " · " + c.status),
    ].join("\n")
    try {
      await navigator.clipboard.writeText(text)
      setMessage("Bilan copié sans identifiant personnel.")
    } catch {
      setMessage("Copie indisponible. Le bilan reste affiché ci-dessus.")
    }
  }
  return (
    <details className="card py-4 sm:py-4">
      <RowTitle icon={Radio}>Diagnostic Bluetooth</RowTitle>
      <div className="mt-4 space-y-3 text-sm">
        <p className="leading-relaxed text-soft">
          Vérifiez les services CMF visibles dans ce navigateur. Un service exposé peut encore nécessiter
          une association. Aucun réglage ne sera modifié.
        </p>
        {report && (
          <dl className="divide-y divide-soft/15">
            {report.map((c) => (
              <div key={c.code} className="row py-2">
                <dt>
                  {c.label} <span className="font-mono text-xs text-soft">{c.code}</span>
                </dt>
                <dd>{c.status}</dd>
              </div>
            ))}
          </dl>
        )}
        {report?.some((c) => c.status === "Non autorisé") && (
          <p className="text-xs text-soft">
            Sélectionnez la montre de nouveau via « Choisir une montre » pour demander l’accès à ces
            services.
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <button className="pill flex-1 bg-ink text-page" disabled={busy} onClick={inspect}>
            {busy ? "Vérification…" : report ? "Revérifier" : "Vérifier les services"}
          </button>
          {report && (
            <button className="pill" onClick={copy}>
              Copier le bilan
            </button>
          )}
        </div>
        <p className="text-xs text-soft" role="status">
          {message}
        </p>
      </div>
    </details>
  )
}
