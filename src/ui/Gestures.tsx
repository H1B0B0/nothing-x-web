import { actionName, gestureGuide, gestureName } from "../device/gestureGuide"
import {
  defaultAction,
  planGestures,
  sameControls,
  sameSlot,
  type GestureBatch,
} from "../device/gesturePlan"
import { useState } from "react"
import type { ControlGroup } from "../device/models"
import type { Device } from "../device/useDevice"
import { Options, Select } from "./Controls"

function GroupActions({ device: d, group }: { device: Device; group: ControlGroup }) {
  const [review, setReview] = useState<GestureBatch>()
  const { side, button, slots } = group
  const get = (mode: GestureBatch["mode"]) =>
    planGestures(d.model, d.state.firmware, d.state.gestures, side, button, mode)
  const defaults = get("defaults")
  const mirror = get("mirror")
  const fresh = review && sameControls(review.before, d.state.gestures)
  if (!defaults?.after.length && !mirror?.after.length && !review) return null
  return (
    <section className="space-y-3 border-t border-soft/15 pt-4 text-sm">
      {review ? (
        <>
          <h3 className="font-medium">
            {group.label} · {review.mode === "defaults" ? "Gestes par défaut" : "Copie des gestes"}
          </h3>
          {fresh ? (
            <ul className="space-y-2">
              {review.after.map((g) => {
                const current = review.before.find((h) => sameSlot(h, g))!
                return (
                  <li key={g.type}>
                    <div className="text-xs text-soft">{gestureName(d.model, side, button, g.type)}</div>
                    <div>
                      {actionName(current.action, slots[g.type])} → {actionName(g.action, slots[g.type])}
                    </div>
                  </li>
                )
              })}
            </ul>
          ) : (
            <p role="status">Les gestes ont changé. Vérifiez à nouveau les valeurs.</p>
          )}
          <div className="flex flex-wrap gap-2">
            {fresh && (
              <button
                className="pill bg-ink text-page"
                onClick={() => {
                  d.change({ gestureBatch: review })
                  setReview(undefined)
                }}
              >
                Appliquer les gestes
              </button>
            )}
            <button className="pill bg-tile" onClick={() => setReview(undefined)}>
              Annuler
            </button>
          </div>
        </>
      ) : (
        <div className="flex flex-wrap gap-2">
          {!!defaults?.after.length && (
            <button className="pill bg-tile" onClick={() => setReview(defaults)}>
              Gestes par défaut
            </button>
          )}
          {!!mirror?.after.length && (
            <button className="pill bg-tile" onClick={() => setReview(mirror)}>
              Copier depuis {side === 2 ? "la droite" : "la gauche"}
            </button>
          )}
        </div>
      )}
    </section>
  )
}

export function Gestures({ device: d }: { device: Device }) {
  const groups = d.profile.controls
  const [side, set] = useState(groups[0]?.label)
  const group = groups.find((g) => g.label === side) ?? groups[0]
  if (!group) return null
  const { slots } = group
  const guide = gestureGuide(d.model, group.side)
  const rows = d.state.gestures
    ?.filter((g) => g.side === group.side && g.common === group.button && slots[g.type])
    .sort((a, b) => a.type - b.type)
  return (
    <>
      <Options options={groups.map((g) => g.label)} current={group.label} select={set} />
      {rows?.length ? (
        rows.map((g) => {
          const allowed = slots[g.type]
          const external = !allowed.includes(g.action)
          const current = actionName(g.action, allowed)
          const original = defaultAction(d.model, d.state.firmware, group, g.type)
          const label = gestureName(d.model, group.side, group.button, g.type)
          return (
            <div key={g.type} className="space-y-2">
              <label className="flex flex-col gap-2 text-sm sm:flex-row sm:items-center sm:justify-between">
                <span className="sm:max-w-[40%]">{label}</span>
                <Select
                  compact
                  value={g.action}
                  onChange={(e) => {
                    if (
                      external &&
                      !confirm(
                        "Remplacer « " +
                          current +
                          " » ? Cette action ne pourra pas être rétablie depuis la PWA.",
                      )
                    )
                      return
                    d.change({ gesture: { ...g, action: Number(e.target.value) } })
                  }}
                >
                  {external && (
                    <option disabled value={g.action}>
                      {current}
                    </option>
                  )}
                  {allowed.map((a) => (
                    <option key={a} value={a}>
                      {actionName(a, allowed)}
                    </option>
                  ))}
                </Select>
              </label>
              {external && (
                <p className="text-xs text-soft">
                  {[31, 32, 33].includes(g.action)
                    ? "Action liée à Nothing OS."
                    : "Action non configurable sur ce profil."}{" "}
                  Changer ce geste la remplacera.
                </p>
              )}
              {!external &&
                original !== undefined &&
                original !== g.action &&
                allowed.includes(original) && (
                  <button
                    className="min-h-8 text-left text-xs text-soft underline underline-offset-4 hover:text-ink"
                    aria-label={label + " · Rétablir " + actionName(original, allowed)}
                    onClick={() => {
                      if (confirm(label + " · Rétablir « " + actionName(original, allowed) + " » ?"))
                        d.change({ gesture: { ...g, action: original } })
                    }}
                  >
                    Rétablir · {actionName(original, allowed)}
                  </button>
                )}
              {g.action === 37 && (
                <p className="text-xs text-soft">
                  L’enregistrement automatique dépend du téléphone. La note vocale locale démarre
                  uniquement depuis les réglages.
                </p>
              )}
            </div>
          )
        })
      ) : (
        <p>Aucun geste configurable reçu pour ce profil.</p>
      )}
      <GroupActions
        key={[d.active?.id ?? d.model, group.side, group.button].join("-")}
        device={d}
        group={group}
      />
      {d.state.magicEvent && (
        <p role="status" className="text-xs text-soft">
          Dernière demande d’actualités · {new Date(d.state.magicEvent.at).toLocaleTimeString("fr-FR")}.
          La lecture nécessite le service Nothing OS.
        </p>
      )}
      {guide.length > 0 && (
        <details className="rounded-3xl bg-tile px-5 py-4 text-sm">
          <summary className="cursor-pointer font-medium">Guide des gestes</summary>
          <dl className="mt-3 divide-y divide-soft/15">
            {guide.map(([gesture, action]) => (
              <div className="grid gap-1 py-2" key={gesture}>
                <dt className="text-xs text-soft">{gesture}</dt>
                <dd>{action}</dd>
              </div>
            ))}
          </dl>
        </details>
      )}
      <p className="text-sm text-soft">
        {d.status === "demo"
          ? "Ces changements sont simulés."
          : "Chaque sélection est envoyée immédiatement. La copie et la restauration demandent une confirmation."}
      </p>
    </>
  )
}
