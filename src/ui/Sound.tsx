import { AudioLines, CircleOff, Ear, SlidersHorizontal, Waves } from "lucide-react"
import { bassRestriction } from "../device/settings"
import { strengths } from "../device/models"
import type { Device } from "../device/useDevice"
import { Wave } from "./Graphics"
import { Switch, Toggle } from "./Controls"

export function NoiseModes({ device: { state, change, pending, profile } }: { device: Device }) {
  const active = (state.anc ?? 5) < 5
  const remembered = active ? state.anc : state.lastAnc
  const resume = remembered && profile.levels.includes(remembered) ? remembered : 1
  return (
    <div className={profile.passThrough ? "grid grid-cols-3 gap-1" : "grid grid-cols-2 gap-1"}>
      {(
        [
          ["Réduction", AudioLines, 1],
          ["Transparence", Ear, 7],
          ["Désactivé", CircleOff, 5],
        ] as const
      )
        .filter(([, , n]) => profile.passThrough || n !== 7)
        .map(([label, Icon, n]) => (
          <button
            key={n}
            disabled={!state.anc || !!state.studio}
            aria-busy={pending.anc !== undefined && (n === 1 ? active : n === state.anc)}
            className="group flex flex-col items-center gap-2 bg-transparent text-xs sm:text-sm"
            aria-pressed={n === 1 ? active : n === state.anc}
            onClick={() => change({ anc: n === 1 ? resume : n })}
          >
            <span className="grid size-16 place-items-center rounded-full bg-tile group-aria-busy:ring-2 group-aria-busy:ring-offset-2 group-aria-busy:ring-offset-panel group-aria-busy:ring-accent/50 group-hover:brightness-125 group-aria-pressed:bg-accent group-aria-pressed:text-white sm:size-[72px]">
              <Icon size={28} strokeWidth={1.6} />
            </span>
            {label}
          </button>
        ))}
    </div>
  )
}

export function Sound({ device: d }: { device: Device }) {
  const { state, profile: p, change } = d
  const active = (state.anc ?? 5) < 5
  return (
    <div className="grid min-w-0 gap-4 lg:gap-5">
      {p.anc ? (
        <section className="card flex flex-col justify-between gap-6 max-sm:px-4">
          <h2 className="title flex items-center gap-3">
            <Waves size={22} />
            Contrôle du bruit
          </h2>
          <NoiseModes device={d} />
          {active && !state.studio && p.levels.length > 1 ? (
            <div className="flex rounded-full bg-page p-1">
              {p.levels.map((n) => (
                <button
                  key={n}
                  onClick={() => change({ anc: n })}
                  aria-pressed={state.anc === n}
                  className="flex-1 rounded-full py-2 text-xs font-medium text-soft hover:text-ink aria-pressed:bg-ink aria-pressed:text-page sm:text-sm"
                >
                  {strengths[n]}
                </button>
              ))}
            </div>
          ) : (
            <p className="grid h-11 place-items-center text-center text-sm text-soft">
              {!state.anc
                ? "En attente d’une réponse de l’appareil"
                : state.anc === 7
                  ? "Les sons ambiants restent audibles."
                  : state.anc === 5
                    ? "Le contrôle du bruit est désactivé."
                    : "Réduction du bruit active"}
            </p>
          )}
        </section>
      ) : (
        <section className="card space-y-5">
          <h2 className="title">Écoute</h2>
          {p.speaker ? (
            <p className="text-sm text-soft">Consultez les modes de l’enceinte dans Réglages.</p>
          ) : (
            <p className="text-sm text-soft">Le contrôle du bruit est indisponible sur ce profil.</p>
          )}
          {p.inEar && (
            <Switch
              value={state.inEar}
              label="Détection intra-auriculaire"
              toggle={(inEar) => change({ inEar })}
            />
          )}
        </section>
      )}
      <section className="card flex flex-col justify-between max-sm:px-4">
        <div className="row">
          <h2 className="title flex items-center gap-3">
            <SlidersHorizontal size={21} />
            Égaliseur
          </h2>
          {state.eq !== undefined && !p.presets[state.eq] && (
            <span className="text-xs text-soft">
              {p.customMode === state.eq ? "Personnalisé" : "Autre profil"}
            </span>
          )}
        </div>
        {state.advanced || state.studio || state.precision ? (
          <p className="my-4 text-sm text-soft">
            {state.studio
              ? "Mode studio actif sur le casque."
              : d.model === "B192"
                ? "Égaliseur actif · Consultez les bandes dans Réglages."
                : "Égaliseur avancé actif · Modifiez les bandes dans Réglages."}
          </p>
        ) : (
          <Wave preset={state.eq} compact={!!p.bassSteps} />
        )}
        <div className={p.presets.length === 4 ? "flex gap-1.5" : "grid grid-cols-3 gap-2"}>
          {(p.presets.length === 4 ? [0, 3, 2, 1] : [0, 3, 1, 5, 2, 4]).map((n) => (
            <button
              key={n}
              disabled={
                state.eq === undefined ||
                !!state.advanced ||
                !!state.studio ||
                !!state.precision ||
                !!state.night ||
                (p.speaker && !!state.spatial) ||
                !!state.endurance ||
                state.leakage === 2
              }
              aria-busy={d.pending.eq === n}
              onClick={() => change({ eq: n })}
              aria-pressed={
                !state.advanced && !state.precision && !state.studio && !state.night && state.eq === n
              }
              className="flex-1 rounded-full bg-tile transition-none! aria-busy:ring-2 aria-busy:ring-accent/60 py-2.5 text-xs font-medium hover:brightness-125 aria-pressed:bg-ink aria-pressed:text-page sm:text-sm"
            >
              {p.presets[n]}
            </button>
          ))}
        </div>
        {p.bassSteps && <BassBoost device={d} steps={p.bassSteps.length} />}
      </section>
    </div>
  )
}

function BassBoost({ device, steps }: { device: Device; steps: number }) {
  const { bass } = device.state
  const restricted = bassRestriction(device.model, device.state)
  const pending = !!device.pending.bass
  function select(enabled: boolean, level: number) {
    device.change({ bass: { enabled, level } })
  }
  return (
    <div className="mt-4 border-t border-soft/20 pt-3">
      <div className="row flex-wrap gap-y-2">
        <button
          type="button"
          role="switch"
          aria-busy={pending}
          aria-label="Boost Bass"
          aria-checked={!!bass?.enabled}
          disabled={!bass || (!!restricted && !bass.enabled)}
          onClick={() => bass && select(!bass.enabled, bass.level || 1)}
          className="flex min-h-11 items-center gap-3 text-sm font-medium"
        >
          <Toggle on={!!bass?.enabled} /> Boost Bass
        </button>
        {!bass || restricted ? (
          <button
            aria-label="Actualiser le Boost Bass"
            className="text-xs text-soft underline"
            onClick={device.refresh}
          >
            Actualiser
          </button>
        ) : (
          <div
            className="flex flex-1 gap-1 rounded-full bg-page p-1"
            role="group"
            aria-label="Intensité du Boost Bass"
          >
            {Array.from({ length: steps }, (_, i) => i + 1).map((level) => (
              <button
                key={level}
                aria-label={"Boost Bass niveau " + level}
                aria-pressed={bass.enabled && bass.level === level}
                onClick={() => select(true, level)}
                className="min-w-8 flex-1 rounded-full py-2 text-sm font-medium text-soft hover:bg-tile aria-pressed:bg-ink aria-pressed:text-page"
              >
                {level}
              </button>
            ))}
          </div>
        )}
      </div>
      {(restricted || !bass) && (
        <p className="mt-1 text-xs text-soft">{restricted ?? "Niveau non communiqué par l’appareil."}</p>
      )}
    </div>
  )
}
