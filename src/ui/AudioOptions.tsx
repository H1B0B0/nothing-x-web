import { standbyMinutes } from "../device/settings"
import { Explore } from "./Explore"
import { EqLibrary } from "./EqLibrary"
import { useState } from "react"
import { audioOptions, blocked, type AudioOption } from "../device/audioOptions"
import { neutralBands, ranges, type Band } from "../device/bands"
import type { Device } from "../device/useDevice"
import { Select, Switch } from "./Controls"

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
            Veille automatique
            <Select
              compact
              value={d.state.standby.minutes}
              onChange={(e) => {
                const standbyDelay = Number(e.target.value)
                if (
                  d.status === "demo" ||
                  confirm("Appliquer ce délai de veille expérimental et vérifier la réponse du casque ?")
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
            Durée d’inactivité avant la mise en veille. Le résultat dépend du firmware.
          </p>
        </div>
      )}
      {d.profile.speaker && d.state.speakerBass && d.state.speakerGroup?.mode !== "party" && (
        <div>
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
          <p className="text-xs text-soft">
            Conserve le niveau de l’enceinte. Une intensité valide est nécessaire. Désactivez le mode
            nuit et l’audio spatial avant activation.
          </p>
        </div>
      )}
      <CustomEq device={d} />
      {options.map((o) => (
        <Setting key={o.key} device={d} option={o} />
      ))}
      {d.model === "B192" && d.state.precision === 1 && (
        <DriverBands name="Précision" bands={d.state.precisionBands} />
      )}
      {d.model === "B192" && d.state.advanced === 1 && (
        <DriverBands name="Principal" bands={d.state.bands} />
      )}
      {d.model === "B192" && d.state.advanced === 1 && d.state.bands && (
        <Explore values={d.state.bands} />
      )}
      {d.model === "B192" && <ProLibrary device={d} />}
      {d.model !== "B192" &&
        d.state.advanced === 1 &&
        (d.state.bands ? (
          <Bands device={d} initial={d.state.bands} key={JSON.stringify(d.state.bands)} />
        ) : (
          <p className="text-sm text-soft">Bandes non communiquées par l’appareil.</p>
        ))}
    </section>
  )
}

function ProLibrary({ device: { state } }: { device: Device }) {
  const [preview, setPreview] = useState<{ main: Band[]; precision?: Band[] }>()
  // Do not export the main curve alone when the companion curve is still loading.
  const complete =
    state.advanced === 1 && (state.precision === 0 || (state.precision === 1 && state.precisionBands))
  return (
    <div className="space-y-2">
      <EqLibrary
        model="B192"
        values={preview ? preview.main : complete ? (state.bands ?? []) : []}
        precision={
          preview ? preview.precision : state.precision === 1 ? state.precisionBands : undefined
        }
        preview={(main, precision) => setPreview({ main, precision })}
      />
      {preview ? (
        <>
          <DriverBands name="Aperçu principal" bands={preview.main} />
          {preview.precision && <DriverBands name="Aperçu de précision" bands={preview.precision} />}
          <button className="pill bg-tile" onClick={() => setPreview(undefined)}>
            Quitter l’aperçu
          </button>
        </>
      ) : (
        (!complete || !state.bands) && (
          <p className="text-xs text-soft">
            Importez un QR ou activez les courbes sur le casque pour les consulter et les partager.
          </p>
        )
      )}
    </div>
  )
}

function DriverBands({ name, bands }: { name: string; bands?: Band[] }) {
  return (
    <details className="rounded-2xl bg-tile p-4 text-sm">
      <summary className="cursor-pointer">{name} · Lecture seule</summary>
      {bands ? (
        <table className="mt-3 w-full text-right font-mono text-xs">
          <thead>
            <tr>
              <th>Hz</th>
              <th>dB</th>
              <th>Q</th>
            </tr>
          </thead>
          <tbody>
            {bands.map((b, i) => (
              <tr key={i}>
                <td>{Math.round(b.frequency)}</td>
                <td>{b.gain.toFixed(1)}</td>
                <td>{b.quality.toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="mt-2 text-soft">Bandes non communiquées par le casque.</p>
      )}
    </details>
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
      <div className="row">
        {o.label}
        <span className="text-sm text-soft">
          {o.choices[current].label}
          {o.key === "studio" ? " · interrupteur du casque" : ""}
        </span>
      </div>
    )
  const toggle = [
    "night",
    "advanced",
    "soundProfile",
    "ancProfile",
    "transparency",
    "endurance",
    "moreVolume",
    "adapterVolume",
  ].includes(o.key)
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
      {o.key === "night" && d.state.nightMinutes != null && (
        <p className="text-xs text-soft">
          {d.state.nightMinutes > 0
            ? "Arrêt automatique indiqué par l’enceinte · " + d.state.nightMinutes + " min"
            : "Aucune minuterie indiquée."}{" "}
          Le retour au mode normal efface la minuterie.
        </p>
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

function Bands({ device, initial }: { device: Device; initial: Band[] }) {
  const [values, set] = useState(initial)
  const [index, select] = useState(0)
  const band = values[index]
  const [min, , max] = ranges[index]
  const controls: [keyof Band, string, number, number, number, string][] = [
    ["gain", "Gain", -6, 6, 0.1, " dB"],
    ["frequency", "Fréquence", min, max, 1, " Hz"],
    ["quality", "Facteur Q", 0.1, 10, 0.1, ""],
  ]
  return (
    <div className="space-y-4 rounded-3xl bg-tile p-4">
      <h4 className="text-sm">Égaliseur · 8 bandes</h4>
      <EqLibrary model={device.model} values={values} preview={set} />
      <div className="grid grid-cols-4 gap-1">
        {values.map(({ frequency, gain }, i) => (
          <button
            key={i}
            className="rounded-2xl bg-page py-2 text-xs aria-pressed:bg-ink aria-pressed:text-page"
            aria-pressed={i === index}
            aria-label={"Bande " + (i + 1)}
            onClick={() => select(i)}
          >
            {frequency >= 1000 ? Number((frequency / 1000).toFixed(2)) + "k" : Math.round(frequency)}
            <span className="mt-1 block font-mono">{gain.toFixed(1)}</span>
          </button>
        ))}
      </div>
      {controls.map(([key, label, low, high, step, unit]) => (
        <label key={key} className="block text-sm">
          <span className="row">
            {label}
            <span className="font-mono">
              {Number(band[key].toFixed(2))}
              {unit}
            </span>
          </span>
          <input
            type="range"
            className="h-7 w-full accent-accent"
            min={low}
            max={high}
            step={step}
            value={band[key]}
            onChange={(e) =>
              set(values.map((b, i) => (i === index ? { ...band, [key]: Number(e.target.value) } : b)))
            }
          />
        </label>
      ))}
      <div className="flex flex-wrap gap-2">
        <button className="pill" onClick={() => set(neutralBands())}>
          À plat
        </button>
        <button
          className="pill flex-1 bg-ink text-page"
          disabled={JSON.stringify(values) === JSON.stringify(initial)}
          onClick={() => device.change({ bands: values })}
        >
          Appliquer
        </button>
      </div>
    </div>
  )
}

export function CustomEq({ device }: { device: Device }) {
  const { state, profile } = device
  const current = state.eq === profile.customMode
  if (
    profile.speaker &&
    (state.spatial !== 0 || state.night !== 0 || state.speakerGroup?.mode === "party")
  )
    return null
  if (!profile.customMode || state.eq === undefined || state.advanced || state.precision || state.studio)
    return null
  return (
    <div className="space-y-3">
      <button
        className="pill w-full aria-pressed:bg-ink aria-pressed:text-page"
        disabled={!!state.endurance || !!state.moreVolume || state.leakage === 2}
        aria-pressed={current}
        onClick={() => (current ? device.refresh() : device.change({ eq: profile.customMode }))}
      >
        Égaliseur personnalisé
      </button>
      {current &&
        (state.gains ? (
          <Sliders
            key={JSON.stringify(state.gains)}
            gains={state.gains}
            apply={(gains) => device.change({ gains })}
          />
        ) : (
          <p className="text-sm text-soft">
            En attente des trois bandes. Touchez de nouveau pour actualiser.
          </p>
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
