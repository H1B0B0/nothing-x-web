import { Watch } from "./Watch"
import { useState } from "react"
import { Check, RefreshCw } from "lucide-react"
import { actions, devices, gestures, type Model } from "../device/models"
import type { Device } from "../device/useDevice"
import { Options, Switch } from "./Controls"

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
      {d.status === "demo" ? (
        <>
          <p className="text-sm text-soft">
            Choisissez le modèle exact, jumelez-le dans les réglages Bluetooth de l’ordinateur, puis
            cliquez sur Connecter.
          </p>
          <select
            aria-label="Modèle"
            className="w-full rounded-2xl bg-tile p-4"
            value={d.model}
            onChange={(e) => d.select(e.target.value as Model)}
          >
            {Object.entries(devices).map(([id, name]) => (
              <option key={id} value={id}>
                {name} · {id}
              </option>
            ))}
          </select>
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
          La démo simule les mesures et les réglages. La connexion réelle nécessite Chrome ou Edge sur
          ordinateur avec Web Serial.
        </p>
      )}
      <button
        disabled={d.status === "connecting"}
        className="pill w-full bg-ink text-page"
        onClick={d.status === "live" ? d.disconnect : d.connect}
      >
        {d.status === "live" ? "Déconnecter" : "Connecter"}
      </button>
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
        <Switch label="Double connexion" value={d.state.dual} toggle={(dual) => d.change({ dual })} />
      )}
      {d.profile.talk && <MicOptions device={d} />}
      {d.state.leds && <Leds device={d} />}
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
          <label key={g.type} className="row text-sm">
            {gestures[g.type]}
            <select
              className="max-w-[57%] rounded-xl bg-tile p-3"
              value={g.action}
              onChange={(e) => d.change({ gesture: { ...g, action: Number(e.target.value) } })}
            >
              {[...new Set([...slots[g.type], g.action])].map((a) => (
                <option key={a} value={a}>
                  {actions[a] ?? "Autre action"}
                </option>
              ))}
            </select>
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

type InstallEvent = Event & { prompt: () => Promise<unknown> }
let install: InstallEvent | undefined
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault()
  install = e as InstallEvent
})
window.addEventListener("appinstalled", () => {
  install = undefined
})
export function Install() {
  const [available, set] = useState(!!install)
  return (
    <>
      <p className="text-soft">
        Dans Chrome ou Edge, ouvrez le menu du navigateur et choisissez « Installer Nothing X Web ». Vous
        pourrez épingler l’application à la barre des tâches ou au Dock.
      </p>
      {available && (
        <button
          className="pill w-full bg-ink text-page"
          onClick={async () => {
            await install?.prompt()
            install = undefined
            set(false)
          }}
        >
          Installer l’application
        </button>
      )}
      <p className="flex items-center gap-2 text-sm">
        <Check size={16} />
        Le mode démo fonctionne aussi sans écouteurs.
      </p>
    </>
  )
}
