import { speakerBassSteps, standbyMinutes } from "../device/settings"
import { AdvancedEq } from "./AdvancedEq"
import { useState } from "react"
import { audioOptions, blocked, nightDelays, type AudioOption } from "../device/audioOptions"
import type { Device } from "../device/useDevice"
import { Select, Switch } from "./Controls"

const scenes = ["Standard", "Club", "Concert Hall", "Live House", "Studio B"]

export function AudioOptions({ device: d }: { device: Device }) {
  const options = audioOptions(d.model, d.state.firmware).filter((o) => d.state[o.key] !== undefined)
  if (!options.length && !d.profile.customMode && !d.state.standby && d.state.auracast === undefined)
    return null
  return (
    <section className="space-y-4 border-t border-soft/20 pt-5">
      <h3 className="font-medium">Réglages audio</h3>
      {d.state.auracast !== undefined && (
        <div className="space-y-1">
          <div className="row" role="status">
            Auracast
            <span className="text-sm text-soft">
              {d.state.auracast ? "Source connectée" : "Aucune source"}
            </span>
          </div>
          <p className="text-xs text-soft">Choisissez la diffusion dans Nothing X.</p>
        </div>
      )}
      {d.state.standby && (
        <div className="space-y-2">
          <label className="row flex-wrap text-sm">
            {d.state.standby.selector === 1 ? "Veille automatique" : "Extinction automatique"}
            <Select
              compact
              value={d.state.standby.minutes}
              onChange={(e) => {
                const standbyDelay = Number(e.target.value)
                if (
                  d.status === "demo" ||
                  confirm("Appliquer ce délai et vérifier la réponse du casque ?")
                )
                  d.change({ standbyDelay })
              }}
            >
              {standbyMinutes.map((n) => (
                <option key={n} value={n}>
                  {n < 60 ? n + " min" : n / 60 + " h"}
                </option>
              ))}
            </Select>
          </label>
          <p className="text-xs text-soft">
            {d.state.standby.selector === 1
              ? "Sans lecture ni appel, la réduction du bruit reste active pendant ce délai avant l’arrêt du casque."
              : "Le casque s’éteint après cette durée d’inactivité."}
          </p>
        </div>
      )}
      {d.profile.speaker && d.state.speakerBass && d.state.speakerGroup?.mode !== "party" && (
        <div className="space-y-2">
          <Switch
            label="Boost Bass"
            value={
              d.state.speakerBass.strength &&
              (d.state.speakerBass.enabled || (d.state.spatial === 0 && d.state.night === 0))
                ? d.state.speakerBass.enabled
                : undefined
            }
            toggle={(speakerBoost) => d.change({ speakerBoost })}
          />
          {d.state.speakerBass.strength === 0 ? (
            <p className="text-xs text-soft">Intensité non communiquée par l’enceinte.</p>
          ) : d.state.spatial !== 0 || d.state.night !== 0 ? (
            <p className="text-xs text-soft">Désactivez le mode nuit et l’audio virtuel.</p>
          ) : (
            d.state.speakerBass.enabled && (
              <div className="flex gap-1.5" role="group" aria-label="Intensité des basses">
                {speakerBassSteps.map((step, index) => (
                  <button
                    key={step}
                    type="button"
                    className="flex-1 rounded-full bg-tile py-2 text-sm aria-pressed:bg-ink aria-pressed:text-page"
                    aria-pressed={d.state.speakerBass?.strength === step}
                    aria-label={"Niveau de basses " + (index + 1)}
                    onClick={() => d.change({ speakerLevel: index + 1 })}
                  >
                    {index + 1}
                  </button>
                ))}
              </div>
            )
          )}
        </div>
      )}
      <CustomEq device={d} />
      {options.map((o) => (
        <Setting key={o.key} device={d} option={o} />
      ))}
      <AdvancedEq device={d} />
    </section>
  )
}

function Setting({ device: d, option: o }: { device: Device; option: AudioOption }) {
  const current = d.state[o.key]!
  const reason = blocked(d.model, d.state, o.key, current === 0 ? 1 : 0)
  function apply(next: number) {
    if (current === next) return
    if (
      (o.key === "moreVolume" || o.key === "adapterVolume") &&
      next &&
      d.status === "live" &&
      !window.confirm(
        "Baissez le volume avant d’activer ce mode. Le niveau sonore peut augmenter brusquement. Continuer ?",
      )
    )
      return
    if (
      o.restart &&
      d.status === "live" &&
      !window.confirm("Ce réglage peut redémarrer l’appareil et interrompre le son. Continuer ?")
    )
      return
    d.change({ [o.key]: next })
  }
  if (!o.write)
    return (
      <div className="space-y-1">
        <div className="row flex-wrap">
          {o.label}
          <span className="text-sm text-soft">{o.choices[current].label}</span>
        </div>
        {o.key === "spatial" && d.state.audiodoScene !== undefined && (
          <p className="text-xs text-soft" role="status">
            Scène Audiodo · {scenes[d.state.audiodoScene - 1]}
          </p>
        )}
        {o.key === "studio" && (
          <p className="text-xs text-soft" role="status">
            {current ? "Flat EQ désactive l’égaliseur, la transparence et l’audio spatial. " : ""}
            Utilisez le sélecteur de l’oreillette gauche.
          </p>
        )}
      </div>
    )
  const toggle =
    [
      "night",
      "advanced",
      "precision",
      "soundProfile",
      "ancProfile",
      "transparency",
      "endurance",
      "moreVolume",
      "adapterVolume",
    ].includes(o.key) ||
    (o.key === "spatial" && d.profile.speaker)
  return (
    <div className="space-y-1">
      {toggle ? (
        <Switch value={reason ? undefined : current === 1} label={o.label} toggle={(on) => apply(+on)} />
      ) : (
        <label className="row flex-wrap text-sm">
          {o.label}
          <Select
            compact
            value={current}
            disabled={o.choices.every((_, i) => i === current || !!blocked(d.model, d.state, o.key, i))}
            onChange={(e) => apply(Number(e.target.value))}
          >
            {o.choices.map(({ label }, i) => (
              <option key={i} value={i} disabled={!!blocked(d.model, d.state, o.key, i)}>
                {label}
              </option>
            ))}
          </Select>
        </label>
      )}
      {reason && <p className="text-xs text-soft">{reason}</p>}
      {o.key === "spatial" && d.state.audiodoScene !== undefined && (
        <p className="text-xs text-soft" role="status">
          Scène Audiodo · {scenes[d.state.audiodoScene - 1]}
        </p>
      )}
      {o.key === "spatial" && d.model === "B192" && (
        <p className="text-xs text-soft">
          Les scènes Audiodo (Standard, Club, Concert Hall, Live House, Studio B) se règlent dans Nothing
          X.
        </p>
      )}
      {o.key === "precision" && d.model === "B192" && d.state.advanced !== 1 && (
        <p className="text-xs text-soft">
          Activez l’égaliseur principal pour modifier et appliquer les courbes.
        </p>
      )}
      {o.key === "night" && current === 1 && d.state.nightMinutes != null && (
        <label className="row flex-wrap pt-2 text-sm">
          Fin du mode nuit
          <Select
            compact
            value={d.state.nightMinutes}
            disabled={!!blocked(d.model, d.state, "night", 1)}
            onChange={(event) => d.change({ nightDelay: Number(event.target.value) })}
          >
            {!nightDelays.includes(d.state.nightMinutes) && (
              <option disabled value={d.state.nightMinutes}>
                {d.state.nightMinutes} min
              </option>
            )}
            {nightDelays.map((n) => (
              <option key={n} value={n}>
                {n === 0 ? "Sans minuterie" : n === 30 ? "30 min" : n / 60 + " h"}
              </option>
            ))}
          </Select>
        </label>
      )}
      {o.key === "soundProfile" && (
        <p className="text-xs text-soft">Utilise le profil déjà configuré dans Nothing X.</p>
      )}
      {o.key === "soundProfile" && current === 1 && d.state.mimiIntensity !== undefined && (
        <MimiIntensity key={d.state.mimiIntensity} initial={d.state.mimiIntensity} device={d} />
      )}
      {o.key === "codec" && (
        <p className="text-xs text-soft">Le codec utilisé dépend aussi de la source Bluetooth.</p>
      )}
    </div>
  )
}

function MimiIntensity({ device, initial }: { device: Device; initial: number }) {
  const [value, setValue] = useState(initial)
  return (
    <div className="space-y-2 pt-3">
      <label className="block text-sm">
        <span className="row">
          Intensité Mimi <span className="font-mono">{value} %</span>
        </span>
        <input
          type="range"
          min={0}
          max={100}
          value={value}
          className="h-7 w-full accent-accent"
          onChange={(event) => setValue(Number(event.target.value))}
        />
      </label>
      <button
        className="pill w-full bg-tile"
        disabled={value === initial}
        onClick={() => device.change({ mimiIntensity: value })}
      >
        Appliquer l’intensité
      </button>
    </div>
  )
}

export function CustomEq({ device }: { device: Device }) {
  const { state, profile } = device
  const current = state.eq === profile.customMode
  const previous = state.lastPreset ?? profile.presetIds[0]
  if (
    profile.speaker &&
    (state.spatial !== 0 || state.night !== 0 || state.speakerGroup?.mode === "party")
  )
    return null
  if (!profile.customMode || state.eq === undefined || state.advanced || state.studio) return null
  return (
    <div className="space-y-3">
      <button
        className="pill min-h-12 w-full aria-pressed:bg-ink aria-pressed:text-page aria-busy:ring-2 aria-busy:ring-accent/60"
        disabled={!!state.endurance || !!state.moreVolume || state.leakage === 2}
        aria-pressed={current}
        aria-busy={device.pending.eq !== undefined}
        aria-label="Égaliseur personnalisé"
        onClick={() => device.change({ eq: current ? previous : profile.customMode })}
      >
        Égaliseur personnalisé
        {current && (
          <span className="block text-xs font-normal opacity-75">
            Revenir à « {profile.presets[previous]} »
          </span>
        )}
      </button>
      {current &&
        (state.gains ? (
          <Sliders
            key={JSON.stringify(state.gains)}
            gains={state.gains}
            apply={(gains) => device.change({ gains })}
          />
        ) : (
          <div className="row text-sm text-soft">
            <span>En attente des trois bandes.</span>
            <button
              className="min-h-11 underline"
              onClick={device.refresh}
              disabled={device.pending.eq !== undefined}
            >
              Actualiser
            </button>
          </div>
        ))}
    </div>
  )
}
function Sliders({ gains, apply }: { gains: number[]; apply: (v: number[]) => void }) {
  const [values, set] = useState(gains)
  return (
    <div className="space-y-2">
      {["Basses", "Médiums", "Aigus"].map((label, i) => (
        <label key={label} className="block text-sm">
          <span className="row">
            {label}
            <span className="font-mono">{values[i].toFixed(1)} dB</span>
          </span>
          <input
            className="h-7 w-full accent-accent"
            type="range"
            min={-6}
            max={6}
            step={0.5}
            value={values[i]}
            onChange={(event) => set(values.map((v, k) => (k === i ? Number(event.target.value) : v)))}
          />
        </label>
      ))}
      <div className="flex flex-wrap gap-2">
        <button className="pill" onClick={() => set([0, 0, 0])}>
          À plat
        </button>
        <button
          className="pill flex-1 bg-ink text-page"
          disabled={values.every((v, i) => v === gains[i])}
          onClick={() => apply(values)}
        >
          Appliquer
        </button>
      </div>
    </div>
  )
}
