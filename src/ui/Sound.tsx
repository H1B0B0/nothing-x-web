import { AudioLines, CircleOff, Ear, SlidersHorizontal, Waves } from "lucide-react"
import { bassRestriction } from "../device/settings"
import { strengths } from "../device/models"
import type { Device } from "../device/useDevice"
import { EqChart } from "./EqChart"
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
            disabled={!state.anc || (!!state.studio && n === 7)}
            aria-busy={pending.anc !== undefined && (n === 1 ? active : n === state.anc)}
            className="group flex flex-col items-center gap-3 max-sm:gap-2 rounded-2xl bg-transparent text-xs text-soft aria-pressed:font-medium aria-pressed:text-ink sm:text-sm"
            aria-pressed={n === 1 ? active : n === state.anc}
            onClick={() => change({ anc: n === 1 ? resume : n })}
          >
            <span className="grid size-[60px] place-items-center rounded-full bg-tile text-ink ring-offset-panel group-aria-pressed:bg-accent group-aria-pressed:text-white group-aria-pressed:ring-1 group-aria-pressed:ring-accent/70 group-aria-pressed:ring-offset-4 group-aria-busy:ring-2 motion-safe:transition-transform group-enabled:group-hover:scale-105 max-sm:size-[52px] max-sm:group-aria-pressed:ring-0 max-sm:group-aria-pressed:ring-offset-0 sm:size-[72px]">
              <Icon size={28} strokeWidth={1.75} />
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
    <div className="contents min-w-0 gap-4 sm:grid lg:gap-5">
      {p.anc ? (
        <section className="card flex flex-col justify-between gap-6 max-sm:gap-4 max-sm:px-4 max-sm:py-4">
          <h2 className="title flex items-center gap-3 max-sm:ml-1 max-sm:text-[17px]">
            <Waves className="max-sm:hidden" size={22} />
            Contrôle du bruit
          </h2>
          <NoiseModes device={d} />
          {active && p.levels.length > 1 ? (
            <div className="space-y-2">
              <div className="flex rounded-full bg-page p-1">
                {p.levels.map((n) => (
                  <button
                    key={n}
                    onClick={() => change({ anc: n })}
                    aria-pressed={state.anc === n}
                    className="flex-1 rounded-full py-2 text-xs max-sm:min-h-9 font-medium text-soft hover:text-ink aria-pressed:bg-ink aria-pressed:text-page sm:text-sm"
                  >
                    {strengths[n]}
                  </button>
                ))}
              </div>
              {!!state.studio && (
                <p className="text-center text-xs text-soft">
                  Mode studio actif · La transparence est désactivée.
                </p>
              )}
            </div>
          ) : !state.anc ? (
            <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-center text-sm text-soft">
              <span>En attente d’une réponse de l’appareil</span>
              <button className="text-xs text-ink underline" onClick={d.refresh}>
                Actualiser
              </button>
            </div>
          ) : (
            <p className="grid h-11 place-items-center text-center text-sm text-soft">
              {state.anc === 7
                ? "Les sons ambiants restent audibles."
                : state.anc === 5
                  ? state.studio
                    ? "Mode studio actif · La transparence est désactivée."
                    : "Le contrôle du bruit est désactivé."
                  : "Réduction du bruit active"}
            </p>
          )}
        </section>
      ) : (
        <section className="card space-y-5">
          <h2 className="title">Écoute</h2>
          {state.speakerGroup ? (
            <div className="space-y-2" role="status">
              <p>
                {
                  { single: "Enceinte seule", stereo: "Mode stéréo", party: "Mode fête (Party Mode)" }[
                    state.speakerGroup.mode
                  ]
                }
              </p>
              {state.speakerGroup.channel && (
                <p className="text-sm text-soft">
                  Canal {state.speakerGroup.channel === "left" ? "gauche" : "droit"}
                </p>
              )}
              {state.speakerGroup.peerBattery !== undefined && (
                <p className="text-sm text-soft">
                  Seconde enceinte · {state.speakerGroup.peerBattery} %
                </p>
              )}
              <p className="text-sm text-soft">
                {
                  {
                    single: "Gérez les groupes dans Nothing X.",
                    stereo: "La double connexion est désactivée en stéréo.",
                    party:
                      "En mode fête, la double connexion, les commandes, l’égaliseur et les basses sont indisponibles.",
                  }[state.speakerGroup.mode]
                }
              </p>
            </div>
          ) : p.speaker ? (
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
      <section
        className={
          "card flex flex-col justify-between " +
          (p.bassSteps
            ? "max-sm:order-last max-sm:rounded-[26px] max-sm:px-5 max-sm:py-3"
            : "max-sm:hidden")
        }
      >
        <div className="hidden sm:contents">
          <div className="row">
            <h2 className="title flex items-center gap-3 max-sm:ml-1 max-sm:text-[17px]">
              <SlidersHorizontal size={21} />
              Égaliseur
            </h2>
            {state.eq !== undefined && !p.presets[state.eq] && (
              <span className="text-xs text-soft">
                {p.customMode === state.eq ? "Personnalisé" : "Autre profil"}
              </span>
            )}
          </div>
          <Equalizer device={d} />
        </div>
        {p.bassSteps && <BassBoost device={d} steps={p.bassSteps.length} />}
      </section>
    </div>
  )
}

export function Equalizer({ device: d }: { device: Device }) {
  const { state, profile: p, change } = d
  if (state.eq === undefined && !state.advanced && !state.studio)
    return (
      <div className="space-y-4 py-4 text-sm text-soft">
        <p>En attente du profil sonore de l’appareil.</p>
        <button className="pill w-full text-ink" onClick={d.refresh}>
          Actualiser l’égaliseur
        </button>
      </div>
    )
  return (
    <>
      {state.advanced || state.studio ? (
        <div className="my-4 text-sm text-soft">
          {state.advanced === 1 &&
            state.bands &&
            !state.studio &&
            !(d.model === "B192" && state.spatial) && <EqChart values={state.bands} />}
          {state.studio
            ? "Mode studio actif sur le casque."
            : "Égaliseur avancé actif · Modifiez les bandes dans Réglages."}
        </div>
      ) : (
        <Wave preset={state.eq} compact={!!p.bassSteps} />
      )}
      <div
        className={
          p.presetIds.length === 4
            ? "grid grid-cols-2 gap-2 sm:flex sm:gap-1.5"
            : "grid grid-cols-3 gap-2"
        }
      >
        {p.presetIds.map((n) => (
          <button
            key={n}
            disabled={
              state.eq === undefined ||
              !!state.advanced ||
              !!state.studio ||
              !!state.night ||
              (p.speaker &&
                (state.spatial !== 0 || state.night !== 0 || state.speakerGroup?.mode === "party")) ||
              !!state.endurance ||
              !!state.moreVolume ||
              state.leakage === 2
            }
            aria-busy={d.pending.eq === n}
            onClick={() => change({ eq: n })}
            aria-pressed={!state.advanced && !state.studio && !state.night && state.eq === n}
            className="max-sm:min-h-12 max-sm:text-sm flex-1 rounded-full bg-tile transition-none! aria-busy:ring-2 aria-busy:ring-accent/60 py-2.5 text-xs font-medium hover:brightness-125 aria-pressed:bg-ink aria-pressed:text-page sm:text-sm"
          >
            {p.presets[n]}
          </button>
        ))}
      </div>
    </>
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
    <div className="sm:mt-4 sm:border-t sm:border-soft/20 sm:pt-3">
      <div className="row flex-wrap gap-y-2">
        <button
          type="button"
          role="switch"
          aria-busy={pending}
          aria-label="Boost Bass"
          aria-checked={!!bass?.enabled}
          disabled={!bass || (!!restricted && !bass.enabled)}
          onClick={() => bass && select(!bass.enabled, bass.level || 1)}
          className="flex min-h-11 items-center gap-3 text-sm font-medium max-sm:flex-row-reverse max-sm:flex-1 max-sm:justify-between max-sm:text-base"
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
            className="flex flex-1 gap-1 rounded-full bg-page p-1 max-sm:basis-full"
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
