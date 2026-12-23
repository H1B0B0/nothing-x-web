import { CompatibilityLink } from "./CompatibilityLink"
import { RowTitle } from "./CmfNavigation"
import { Radio } from "lucide-react"
import { useState } from "react"
import { inspectChannels } from "../device/watchChannels"
import type { WatchInfo } from "../device/useWatches"

export function WatchChannels({ watch }: { watch: WatchInfo }) {
  const [report, setReport] = useState<Awaited<ReturnType<typeof inspectChannels>>>()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState("")
  const heart = report?.find((channel) => channel.code === "180D/2A37")
  async function inspect() {
    setReport(undefined)
    const server = watch.server
    if (!server.connected) {
      setMessage("Reconnectez la montre puis réessayez.")
      return
    }
    setMessage("")
    setBusy(true)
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
      ...report.map(({ label, code, status, properties }) => {
        const line = label + " " + code + " · " + status
        if (!properties) return line
        const { notify, indicate, read } = properties
        return line + ` · notify=${+notify} indicate=${+indicate} read=${+read}`
      }),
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
          Ce test vérifie les services sans lire de mesure. Le bilan à partager contient le modèle et les
          fonctions Bluetooth disponibles.
        </p>
        {report && (
          <dl className="divide-y divide-soft/15">
            {report.map((c) => (
              <div key={c.code} className="grid grid-cols-[1fr_auto] items-center gap-2 py-3">
                <dt>
                  {c.label} <span className="font-mono text-xs text-soft">{c.code}</span>
                </dt>
                <dd>{c.status}</dd>
                {c.properties && (
                  <dd className="col-span-2 grid grid-cols-3 gap-1 rounded-2xl bg-tile py-3 text-center text-xs">
                    {(["notify", "indicate", "read"] as const).map((key) => (
                      <span key={key}>
                        <span className="mb-1 block text-soft">
                          {{ notify: "Notifications", indicate: "Indications", read: "Lecture" }[key]}
                        </span>
                        {c.properties?.[key] ? "Oui" : "Non"}
                      </span>
                    ))}
                  </dd>
                )}
              </div>
            ))}
          </dl>
        )}
        {heart &&
          (heart.status === "Absent" || heart.status === "Partiel" || heart.status === "Exposé") && (
            <p className="text-xs leading-relaxed text-soft">
              {heart.properties?.notify || heart.properties?.indicate
                ? "Le capteur annonce la diffusion du pouls. Essayez « Lire le pouls » pour vérifier si des mesures arrivent."
                : heart.properties?.read
                  ? "« Lire le pouls » peut demander une valeur ponctuelle. Le capteur n’annonce pas de diffusion continue."
                  : "Le navigateur ne voit aucun capteur cardiaque standard utilisable. La montre peut toujours effectuer ses propres mesures."}
            </p>
          )}
        {report?.some((c) => c.status === "Accès refusé") && (
          <p className="text-xs text-soft">
            Sélectionnez la montre de nouveau via « Rechercher à proximité » pour demander l’accès à ces
            services.
          </p>
        )}
        {report?.some((c) => c.status === "Indisponible") && (
          <p className="text-xs text-soft">
            Réveillez la montre et relancez le test des services indisponibles.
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
        {report && <CompatibilityLink />}
        <p className="text-xs text-soft" role="status">
          {message}
        </p>
      </div>
    </details>
  )
}
