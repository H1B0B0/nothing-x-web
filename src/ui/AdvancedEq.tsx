import { useState } from "react"
import { Undo2, Redo2 } from "lucide-react"
import { addBand, addPrecisionBand } from "../device/eqCurve"
import {
  neutralBands,
  neutralPrecision,
  precisionRanges,
  ranges,
  validFlexBands,
  type Band,
} from "../device/bands"
import { supported, eqNames } from "../device/eqProfile"
import type { Device } from "../device/useDevice"
import type { Model } from "../device/models"
import { EqLibrary } from "./EqLibrary"
import { EqChart } from "./EqChart"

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

type Curve = { bands: Band[]; precision?: Band[] }
type EditorProps = {
  model: Model
  initial?: Curve
  apply?: (curve: Curve) => void
  precisionEnabled?: boolean
}
const button = "pill bg-page"
const note = "text-xs leading-relaxed text-soft"

// Import, undo and drag all work on an immutable local draft. Applying sends
// the draft explicitly through the parent device session with readback checks.
function Editor({ model, initial, apply, precisionEnabled = false }: EditorProps) {
  const pro = model === "B192"
  const flexPrecision = pro && !!apply
  const [history, setHistory] = useState<Curve[]>(initial ? [initial] : [])
  const [position, setPosition] = useState(0)
  const [dragging, setDragging] = useState(false)
  const [precision, setPrecision] = useState(false)
  const [selected, select] = useState(0)
  const [preview, setPreview] = useState(false)
  const draft = history[position]
  const mid = !!(precision && draft?.precision)
  const values = mid ? draft.precision! : draft?.bands
  const index = Math.min(selected, (values?.length ?? 1) - 1)
  const band = values?.[index]
  const [low, , high] = mid
    ? flexPrecision
      ? [5000, 0, 15000]
      : precisionRanges[index]
    : pro
      ? [20, 0, 20000]
      : ranges[index]
  const limit = pro ? 15 : 6
  const controls: [keyof Band, string, number, number, number, string][] = [
    ["gain", "Gain", -limit, limit, 0.1, "dB"],
    ["frequency", "Fréquence", low, high, 1, "Hz"],
    ["quality", "Facteur Q", 0.1, 10, 0.1, ""],
  ]
  function validCurve(curve: Curve) {
    if (!flexPrecision) return supported(model, curve.bands, curve.precision)
    return (
      validFlexBands(curve.bands, "main") &&
      (curve.precision === undefined || validFlexBands(curve.precision, "precision"))
    )
  }
  function record(curve: Curve) {
    if (!validCurve(curve)) return
    const next = [...history.slice(0, position + (dragging ? 0 : 1)), curve].slice(-32)
    setHistory(next)
    setPosition(next.length - 1)
  }
  function change(bands: Band[]) {
    record(mid ? { ...draft, precision: bands } : { ...draft, bands })
  }
  function edit(key: keyof Band, value: number) {
    if (value !== band[key]) change(values.map((b, i) => (i === index ? { ...b, [key]: value } : b)))
  }
  function load(curve: Curve) {
    setPreview(true)
    record(curve)
    setPrecision(false)
    select(0)
  }
  function reset() {
    setHistory(initial ? [initial] : [])
    setPosition(0)
    select(0)
    setPrecision(false)
    setPreview(false)
  }
  const original = mid ? initial?.precision : initial?.bands
  const tabChanged = JSON.stringify(values) !== JSON.stringify(original)
  const changed = JSON.stringify(draft) !== JSON.stringify(initial)
  return (
    <div className="space-y-3 rounded-3xl bg-tile p-4">
      <h4 className="text-sm font-medium">
        {pro
          ? apply
            ? "Égaliseur principal et de précision"
            : "Profils du casque · Copie locale"
          : "Égaliseur · 8 bandes"}
      </h4>
      {!apply && (
        <p className={note}>
          {pro
            ? "Activez l’égaliseur principal pour appliquer une courbe au casque, ou créez un profil local à exporter en QR. Le mode studio se règle sur le casque."
            : "Enregistrez le profil, puis activez l’égaliseur avancé et rechargez-le pour l’appliquer."}
        </p>
      )}
      <EqLibrary
        model={model}
        values={draft?.bands ?? []}
        precision={draft?.precision}
        localOnly={!apply}
        preview={(bands, precision) => load({ bands, precision })}
      />
      {!draft ? (
        <button
          className="pill w-full bg-ink text-page"
          onClick={() => load({ bands: neutralBands(), precision: neutralPrecision() })}
        >
          Créer un profil local
        </button>
      ) : (
        <>
          {pro && preview && (
            <>
              <DriverBands name="Aperçu principal" bands={draft.bands} />
              {draft.precision && <DriverBands name="Aperçu de précision" bands={draft.precision} />}
            </>
          )}
          {pro && (
            <div className="flex flex-wrap gap-2">
              <button
                className="pill bg-page aria-pressed:bg-ink aria-pressed:text-page"
                aria-pressed={!mid}
                onClick={() => {
                  setPrecision(false)
                  select(0)
                }}
              >
                Principal
              </button>
              {draft.precision ? (
                <button
                  className="pill bg-page aria-pressed:bg-ink aria-pressed:text-page"
                  aria-pressed={mid}
                  onClick={() => {
                    setPrecision(true)
                    select(0)
                  }}
                >
                  Précision
                </button>
              ) : (
                <button
                  className={button}
                  onClick={() => {
                    record({ ...draft, precision: neutralPrecision() })
                    setPrecision(true)
                    select(0)
                  }}
                >
                  Ajouter la précision
                </button>
              )}
            </div>
          )}
          {apply && pro && draft.precision && !precisionEnabled && (
            <p className={note}>
              Activez l’égaliseur de précision ci-dessus pour envoyer aussi la courbe de précision au
              casque.
            </p>
          )}
          {flexPrecision && !supported(model, draft.bands, draft.precision) && (
            <p className={note}>
              L’export QR nécessite 4 bandes de précision réparties entre 5 et 10 kHz.
            </p>
          )}
          <EqChart values={values} compare={tabChanged ? original : undefined} precision={mid} />
          <div className="row">
            <p className={note}>
              Réponse estimée{tabChanged && original ? " · Pointillés pour la courbe initiale" : ""}
            </p>
            <div className="flex gap-1">
              <button
                className="round"
                disabled={position === 0}
                aria-label="Annuler la modification"
                onClick={() => setPosition(position - 1)}
              >
                <Undo2 size={17} />
              </button>
              <button
                className="round"
                disabled={position >= history.length - 1}
                aria-label="Rétablir la modification"
                onClick={() => setPosition(position + 1)}
              >
                <Redo2 size={17} />
              </button>
            </div>
          </div>
          <div className="grid grid-cols-4 gap-1">
            {values.map(({ frequency, gain }, i) => (
              <button
                key={i}
                className="min-w-0 rounded-2xl bg-page py-2 text-xs aria-pressed:bg-ink aria-pressed:text-page"
                aria-label={"Bande " + (i + 1)}
                aria-pressed={index === i}
                onClick={() => select(i)}
              >
                {frequency >= 1000 ? Number((frequency / 1000).toFixed(2)) + "k" : Math.round(frequency)}
                <span className="mt-1 block font-mono">{gain.toFixed(1)}</span>
              </button>
            ))}
          </div>
          {pro && (!mid || flexPrecision) && (
            <div className="flex flex-wrap gap-2">
              <button
                className={button}
                disabled={values.length >= (mid ? 4 : 8)}
                onClick={() => {
                  change(mid ? addPrecisionBand(values) : addBand(values))
                  select(values.length)
                }}
              >
                Ajouter une bande
              </button>
              <button
                className={button}
                disabled={values.length <= 1}
                onClick={() => change(values.filter((_, i) => i !== index))}
              >
                Retirer la bande
              </button>
            </div>
          )}
          {controls.map(([key, label, min, max, step, unit]) => (
            <div key={key} className="space-y-1">
              <label className="row text-sm">
                {label}
                <span className="flex items-center gap-1 font-mono text-xs">
                  <input
                    key={index + "-" + band[key]}
                    type="number"
                    min={min}
                    max={max}
                    step="any"
                    aria-label={"Saisie · " + label}
                    defaultValue={Number(band[key].toFixed(3))}
                    className="w-20 rounded-lg bg-page px-2 py-2 text-right"
                    onKeyDown={(e) => {
                      if (e.key === "Enter") e.currentTarget.blur()
                    }}
                    onBlur={(e) => {
                      const field = e.currentTarget
                      if (field.value !== field.defaultValue && field.value && field.checkValidity())
                        edit(key, field.valueAsNumber)
                      else field.value = field.defaultValue
                    }}
                  />
                  {unit}
                </span>
              </label>
              <input
                type="range"
                min={min}
                max={max}
                step={step}
                value={band[key]}
                aria-label={label}
                aria-valuetext={Number(band[key].toFixed(3)) + " " + unit}
                className="h-7 w-full accent-accent"
                onPointerDown={() => setDragging(false)}
                onPointerUp={() => setDragging(false)}
                onPointerCancel={() => setDragging(false)}
                onBlur={() => setDragging(false)}
                onChange={(e) => {
                  edit(key, e.currentTarget.valueAsNumber)
                  if (e.currentTarget.matches(":active")) setDragging(true)
                }}
              />
            </div>
          ))}
          <div className="flex flex-wrap gap-2">
            <button
              className={button}
              onClick={() => change(pro ? values.map((b) => ({ ...b, gain: 0 })) : neutralBands())}
            >
              À plat
            </button>
            {apply && (
              <button
                className="pill flex-1 bg-ink text-page"
                disabled={!changed}
                onClick={() => apply(draft)}
              >
                Appliquer
              </button>
            )}
            {pro && mid && (
              <button
                className={button}
                onClick={() => {
                  record({ bands: draft.bands })
                  setPrecision(false)
                  select(0)
                }}
              >
                Retirer la précision
              </button>
            )}
            {pro && preview && (
              <button className={button} onClick={reset}>
                Quitter l’aperçu
              </button>
            )}
          </div>
        </>
      )}
    </div>
  )
}

export function AdvancedEq({ device: d }: { device: Device }) {
  const [local, setLocal] = useState(false)
  const { model, state } = d
  if (!eqNames[model]) return null
  if (model === "B192") {
    const active = state.advanced === 1 && !state.studio && !state.spatial && !state.detail
    const bands = state.advanced === 1 && state.bands?.length ? state.bands : undefined
    const precision =
      state.advanced === 1 && state.precision === 1 && state.precisionBands?.length
        ? state.precisionBands
        : undefined
    const editable =
      bands &&
      validFlexBands(bands, "main") &&
      (precision === undefined || validFlexBands(precision, "precision"))
    const initial = editable ? { bands, precision } : undefined
    return (
      <>
        {state.advanced === 1 && !bands && (
          <div className="row text-sm text-soft">
            <span>Bandes principales non communiquées par le casque.</span>
            <button className="min-h-11 underline" onClick={d.refresh}>
              Actualiser
            </button>
          </div>
        )}
        {state.advanced === 1 && bands && !editable && (
          <>
            <DriverBands name="Principal" bands={bands} />
            {state.precision === 1 && <DriverBands name="Précision" bands={precision} />}
            <p className={note}>
              Les courbes reçues sont hors plage éditable. Elles restent consultables séparément.
            </p>
          </>
        )}
        <Editor
          key={JSON.stringify([active, initial])}
          model={model}
          initial={initial}
          precisionEnabled={state.precision === 1}
          apply={
            active
              ? ({ bands: nextBands, precision: nextPrecision }) =>
                  d.change({ flexEq: { bands: nextBands, precision: nextPrecision } })
              : undefined
          }
        />
      </>
    )
  }
  if (state.advanced === 1)
    return state.bands ? (
      <Editor
        key={JSON.stringify(state.bands)}
        model={model}
        initial={{ bands: state.bands }}
        apply={({ bands }) => d.change({ bands })}
      />
    ) : (
      <p className="text-sm text-soft">Bandes non communiquées par l’appareil.</p>
    )
  if (state.advanced !== 0) return null
  return (
    <details onToggle={(e) => e.currentTarget.open && setLocal(true)} className="space-y-3">
      <summary className="cursor-pointer text-sm">Préparer un profil local</summary>
      {local && <Editor model={model} initial={{ bands: neutralBands() }} />}
    </details>
  )
}
