import { CloudSun } from "lucide-react"
import { RowTitle } from "./CmfNavigation"
import { useEffect, useRef, useState } from "react"
import { searchCity, forecast, weather, type Forecast, type City } from "../device/cmf/weather"
import type { WatchModel } from "../device/watchModels"
import type { Run } from "./CmfPanel"

export function CmfWeather({ run, id }: { run: Run; id: WatchModel["id"] }) {
  const [cities, setCities] = useState<City[]>([])
  const [preview, setPreview] = useState<{ city: City; data: Forecast }>()
  const [status, setStatus] = useState("")
  const [loading, setLoading] = useState(false)
  const controller = useRef<AbortController | null>(null)
  useEffect(() => () => controller.current?.abort(), [])
  async function load(job: (signal: AbortSignal) => Promise<void>) {
    controller.current?.abort()
    const op = new AbortController()
    controller.current = op
    setLoading(true)
    setPreview(undefined)
    setStatus("")
    try {
      await job(op.signal)
    } catch {
      if (!op.signal.aborted) setStatus("Météo indisponible. Vérifiez la ville et votre connexion.")
    } finally {
      if (!op.signal.aborted) setLoading(false)
    }
  }
  return (
    <details className="space-y-3 border-t border-soft/15 pt-2">
      <RowTitle icon={CloudSun}>Météo · 7 jours</RowTitle>
      <p className="text-xs leading-relaxed text-soft">
        La recherche envoie à{" "}
        <a className="underline" href="https://open-meteo.com/" target="_blank" rel="noreferrer">
          Open-Meteo
        </a>{" "}
        le nom saisi, puis les coordonnées de la ville choisie. Ce service voit votre adresse IP. Aucune
        géolocalisation automatique.
      </p>
      <fieldset className="min-w-0 space-y-3" disabled={loading}>
        <form
          className="flex flex-wrap gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            const name = String(new FormData(e.currentTarget).get("city"))
            setCities([])
            void load(async (signal) => {
              const results = await searchCity(name, signal)
              if (signal.aborted) return
              setCities(results)
              if (!results.length) setStatus("Aucune ville trouvée.")
            })
          }}
        >
          <input
            name="city"
            minLength={2}
            maxLength={64}
            required
            autoComplete="off"
            className="min-w-24 flex-1 rounded-xl bg-tile px-3 py-3"
            aria-label="Ville météo"
            placeholder="Ville"
          />
          <button className="pill bg-tile">Rechercher la ville</button>
        </form>
        {cities.map((city, i) => (
          <button
            key={i}
            className="block w-full rounded-2xl bg-tile px-4 py-3 text-left"
            onClick={() =>
              void load(async (signal) => {
                const data = await forecast(city, signal)
                if (signal.aborted) return
                weather(id, city.name, data, Date.now())
                setPreview({ city, data })
                setCities([])
              })
            }
          >
            {[city.name, city.region, city.country].filter(Boolean).join(" · ")}
          </button>
        ))}
        {preview && (
          <>
            <p className="text-lg">
              {preview.city.name} · {Math.round(preview.data.current.temperature_2m)} °C
            </p>
            <p className="text-xs text-soft">
              Mise à jour ponctuelle avec les 24 prochaines heures. Les horaires solaires et les icônes
              varient selon la montre.
            </p>
            <button
              className="pill w-full bg-ink text-page"
              onClick={() => run((s) => s.sendWeather(preview.city.name, preview.data))}
            >
              Envoyer la météo à la montre
            </button>
          </>
        )}
      </fieldset>
      {(loading || status) && <p role="status">{loading ? "Recherche…" : status}</p>}
    </details>
  )
}
