import { Watch } from "./Watch"
import { useState } from "react"
import { RefreshCw } from "lucide-react"
import { actions, devices, gestures, type Model } from "../device/models"
import type { Device } from "../device/useDevice"
import { Options, Select, Switch } from "./Controls"

export function Models({
  device: d,
  black,
  color,
}: {
  device: Device
  black: boolean
  color: (v: boolean) => void
}) {
  return (
    <>
      {d.status !== "live" ? (
        <>
          <p className="text-sm text-soft">
            Choisissez le modèle exact, jumelez-le dans les réglages Bluetooth, puis cliquez sur
            Connecter.
          </p>
          <label className="block space-y-2">
            <span className="block text-sm text-soft">Modèle</span>
            <Select
              aria-label="Modèle"
              value={d.model}
              onChange={(e) => d.select(e.target.value as Model)}
            >
              {Object.entries(devices).map(([id, name]) => (
                <option key={id} value={id}>
                  {name} · {id}
                </option>
              ))}
            </Select>
          </label>
        </>
      ) : (
        <p>
          {devices[d.model]} · {d.model}
        </p>
      )}
      {d.profile.talk && (
        <Options
          options={["Blanc", "Noir"]}
          current={black ? "Noir" : "Blanc"}
          select={(v) => color(v === "Noir")}
        />
      )}
      {d.status === "demo" && (
        <p className="text-sm text-soft">
          La démo simule les mesures et les réglages. Cliquez sur Connecter pour utiliser le véritable
          appareil.
        </p>
      )}
      <button
        disabled={d.status === "connecting" || (d.status !== "live" && !navigator.serial)}
        className="pill w-full bg-ink text-page"
        onClick={d.status === "live" ? d.disconnect : d.connect}
      >
        {d.status === "live" ? "Déconnecter" : "Connecter"}
      </button>
      {d.status !== "live" && !navigator.serial && (
        <p className="text-sm text-soft">
          Web Serial indisponible. Essayez Chrome sur Android ou sur ordinateur.
        </p>
      )}
      <Watch />
    </>
  )
}

function Leds({ device: d }: { device: Device }) {
  const [leds, set] = useState(d.state.leds!)
  return (
    <div className="space-y-3">
      <h3>LED du boîtier</h3>
      {["Batterie faible", "Batterie moyenne", "Batterie haute", "En charge", "Charge complète"].map(
        (label, i) => (
          <label key={label} className="row text-sm">
            {label}
            <input
              type="color"
              value={leds[i]}
              onChange={(e) => set(leds.map((v, k) => (i === k ? e.target.value : v)))}
            />
          </label>
        ),
      )}
      <button className="pill" onClick={() => d.change({ leds })}>
        Appliquer les couleurs
      </button>
    </div>
  )
}

function BluetoothTimings({ connection, sound }: Device["timings"]) {
  return (
    <details className="rounded-3xl bg-tile px-5 py-4 text-sm">
      <summary className="cursor-pointer font-medium">Délais Bluetooth</summary>
      <dl className="mt-4 space-y-2 tabular-nums">
        <div className="row">
          <dt>Connexion au premier retour</dt>
          <dd>{connection} ms</dd>
        </div>
        {sound && (
          <>
            <div className="row">
              <dt>Dernier réglage</dt>
              <dd>{sound.control === "anc" ? "Contrôle du bruit" : "Égaliseur"}</dd>
            </div>
            <div className="row">
              <dt>Du clic à l’envoi</dt>
              <dd>{sound.sent} ms</dd>
            </div>
            <div className="row">
              <dt>Du clic à la confirmation</dt>
              <dd>{sound.confirmed === undefined ? "Non confirmé" : sound.confirmed + " ms"}</dd>
            </div>
          </>
        )}
      </dl>
      <p className="mt-3 leading-relaxed text-soft">
        {sound
          ? "La confirmation correspond à la relecture du réglage. Le délai du changement audible reste inconnu."
          : "Modifiez le bruit ou l’égaliseur pour mesurer le délai de confirmation."}
      </p>
    </details>
  )
}

export function Settings({
  device: d,
  theme,
  setTheme,
}: {
  device: Device
  theme: string
  setTheme: (v: string) => void
}) {
  return (
    <>
      <Options options={["Sombre", "Clair", "Système"]} current={theme} select={setTheme} />
      {d.hasControls && (
        <>
          <div className="row">
            <div>
              {devices[d.model]} · {d.model}
              <p className="mt-1 text-sm text-soft">
                {d.status === "demo"
                  ? "Mode démo · valeurs simulées"
                  : "Firmware " + (d.state.firmware || "—")}
              </p>
            </div>
            {d.status === "live" && (
              <button aria-label="Actualiser" className="round bg-tile" onClick={d.refresh}>
                <RefreshCw size={18} />
              </button>
            )}
          </div>
          {d.profile.inEar && (
            <Switch
              label="Détection intra-auriculaire"
              value={d.state.inEar}
              toggle={(inEar) => d.change({ inEar })}
            />
          )}
          <Switch
            label="Faible latence"
            value={d.state.latency}
            toggle={(latency) => d.change({ latency })}
          />
          {d.profile.dual && (
            <Switch
              label="Double connexion"
              value={d.state.dual}
              toggle={(dual) => d.change({ dual })}
            />
          )}
          {d.profile.talk && <MicOptions device={d} />}
          {d.state.leds && <Leds device={d} />}
          {d.status === "live" && <BluetoothTimings {...d.timings} />}
        </>
      )}
      <p className="text-sm leading-relaxed text-soft">
        Application indépendante. Les préférences restent sur cet appareil. Toutes les fonctions sont
        expérimentales et varient selon le firmware.{" "}
        <a
          className="underline"
          href="https://github.com/H1B0B0/nothing-x-web"
          target="_blank"
          rel="noreferrer"
        >
          Code source et crédits
        </a>
      </p>
    </>
  )
}

export function MicOptions({ device: d }: { device: Device }) {
  return (
    <>
      <Switch label="Super Mic du boîtier" value={d.state.mic} toggle={(mic) => d.change({ mic })} />
      {d.state.mic && (
        <Switch
          label="Mode talkie-walkie"
          value={d.state.walkie}
          toggle={(walkie) => d.change({ walkie })}
        />
      )}
    </>
  )
}

export function Gestures({ device: d }: { device: Device }) {
  const sides = Object.keys(d.profile.slots).length ? ["Gauche", "Droite"] : []
  if (Object.keys(d.profile.caseSlots).length) sides.push("Boîtier")
  const [side, set] = useState(sides[0])
  const slots = side === "Boîtier" ? d.profile.caseSlots : d.profile.slots
  const sideId = side === "Boîtier" ? 4 : side === "Droite" ? 3 : 2
  const rows = d.state.gestures?.filter((g) => g.side === sideId && g.common === 1 && slots[g.type])
  return (
    <>
      <Options options={sides} current={side} select={set} />
      {rows?.length ? (
        rows.map((g) => (
          <label
            key={g.type}
            className="flex flex-col gap-2 text-sm sm:flex-row sm:items-center sm:justify-between"
          >
            <span className="sm:max-w-[40%]">{gestures[g.type]}</span>
            <Select
              compact
              value={g.action}
              onChange={(e) => d.change({ gesture: { ...g, action: Number(e.target.value) } })}
            >
              {[...new Set([...slots[g.type], g.action])].map((a) => (
                <option key={a} value={a}>
                  {actions[a] ?? "Autre action"}
                </option>
              ))}
            </Select>
          </label>
        ))
      ) : (
        <p>Aucun geste configurable reçu pour ce profil.</p>
      )}
      <p className="text-sm text-soft">
        {d.status === "demo"
          ? "Ces changements sont simulés."
          : "Les changements sont envoyés directement à l’appareil sélectionné."}
      </p>
    </>
  )
}
