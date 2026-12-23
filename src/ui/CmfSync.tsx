import { useState } from "react"
import { Clock3, RefreshCw } from "lucide-react"
import { clock } from "../device/cmf/records"
import type { WatchModel } from "../device/watchModels"

const primary = "pill flex w-full items-center justify-center gap-2 bg-ink text-page"
const secondary = "pill flex w-full items-center justify-center gap-2 bg-tile"

type Props = {
  id: WatchModel["id"]
  sent: boolean
  compact?: boolean
  retry: () => void
  sync: (observed: string, start: Date) => void
}

export function CmfSync({ id, sent, compact, retry, sync }: Props) {
  const [sample, setSample] = useState<{ start: Date; tick: number; offset: number }>()
  const [confirmed, setConfirmed] = useState(false)
  const [error, setError] = useState("")
  const precise = id === "D398"

  function compare() {
    setError("")
    setConfirmed(false)
    const start = new Date()
    setSample({ start, tick: performance.now(), offset: start.getTimezoneOffset() })
  }

  if (!sample || sent)
    return (
      <div className="space-y-3">
        <button className={precise ? secondary : primary} onClick={retry}>
          <RefreshCw size={16} aria-hidden="true" />
          Réessayer la lecture de la batterie
        </button>
        {!sent && (
          <details open={!compact} className="space-y-3">
            <summary className="cursor-pointer text-xs text-soft">Vérifier l’heure de la montre</summary>
            <p className="text-sm leading-relaxed">
              {precise
                ? "Certaines Watch Pro 2 attendent une mise à l’heure. Si la montre est déjà à l’heure, ne la modifiez pas."
                : "Certaines montres attendent une mise à l’heure avant de transmettre leurs données."}
            </p>
            <p className="text-xs leading-relaxed text-soft">
              {precise
                ? "Relevez l’heure exacte sur la montre en touchant « Comparer les heures »."
                : "Notez la date et l’heure de la montre au moment de toucher le bouton."}{" "}
              Cette comparaison ne change rien sur la montre.
            </p>
            <button className={secondary} onClick={compare}>
              <Clock3 size={16} aria-hidden="true" />
              Comparer les heures
            </button>
          </details>
        )}
      </div>
    )

  const { start, tick, offset } = sample
  function submit(form: HTMLFormElement) {
    const data = new FormData(form)
    const raw = String(data.get("observed"))
    const date = new Date(+start - offset * 60000).toISOString().slice(0, 10)
    const value = precise
      ? date + "T" + raw.slice(0, 2) + ":" + raw.slice(2, 4) + ":" + raw.slice(4)
      : raw
    const valid = () => {
      const now = new Date()
      if (
        now.getTimezoneOffset() !== offset ||
        Math.abs(+now - +start - (performance.now() - tick)) > 250
      )
        throw Error("L’horloge de cet appareil a changé. Recommencez la comparaison.")
      clock(value, start, data.has("confirmed"), now, id)
    }
    try {
      valid()
      if (
        !confirm(
          "Envoyer l’heure actuelle de cet appareil à la montre ? Un recul peut effacer les données. En cas de doute, annulez.",
        )
      )
        return
      valid()
      sync(value, start)
    } catch (e) {
      setError(e instanceof Error ? e.message : "Comparaison impossible.")
    }
  }

  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault()
        submit(e.currentTarget)
      }}
    >
      <div className="rounded-2xl bg-tile px-4 py-3">
        <p className="text-xs text-soft">Cet appareil au moment du contrôle</p>
        <p className="mt-1 font-mono text-3xl tabular-nums">{start.toLocaleTimeString("fr-FR")}</p>
        <p className="text-xs text-soft">
          {start.toLocaleDateString("fr-FR", {
            day: "numeric",
            month: "long",
            year: "numeric",
            timeZoneName: "short",
          })}
        </p>
      </div>
      <label className="block space-y-2">
        <span>
          {precise ? "Heure de la montre au même instant" : "Date et heure lues sur la montre"}
        </span>
        <input
          name="observed"
          type={precise ? "text" : "datetime-local"}
          inputMode={precise ? "numeric" : undefined}
          pattern={precise ? "[0-9]{6}" : undefined}
          maxLength={precise ? 6 : undefined}
          placeholder={precise ? "HHMMSS" : undefined}
          autoComplete="off"
          step={precise ? undefined : "1"}
          className="w-full min-w-0 rounded-2xl bg-tile px-4 py-3 font-mono text-base"
          onChange={() => {
            setError("")
            setConfirmed(false)
          }}
          required
        />
      </label>
      <p className="text-xs leading-relaxed text-soft">
        {precise
          ? "Utilisez un cadran avec les secondes. Saisissez les six chiffres au format 24 h. "
          : ""}
        Vous avez 90 secondes pour confirmer.
      </p>
      <p className="font-medium">Reculer l’heure peut réinitialiser la montre et effacer ses données.</p>
      <label className="flex items-start gap-3">
        <input
          name="confirmed"
          checked={confirmed}
          onChange={(e) => setConfirmed(e.target.checked)}
          className="mt-0.5 size-5 shrink-0"
          type="checkbox"
          required
        />
        {precise
          ? "J’ai vérifié la date, le fuseau et les secondes. La montre retarde de 5 secondes à 5 minutes."
          : "Même date, même fuseau et montre en retard de 1 à 5 minutes."}
      </label>
      {error && (
        <p role="alert" className="rounded-2xl bg-tile px-4 py-3">
          {error}
        </p>
      )}
      <button className={primary}>Synchroniser l’heure</button>
      <button className={secondary} type="button" onClick={() => setSample(undefined)}>
        Annuler la comparaison
      </button>
    </form>
  )
}
