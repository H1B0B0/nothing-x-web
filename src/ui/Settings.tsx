import { dualRestriction } from "../device/settings"
import { VoiceMemo } from "./VoiceMemo"
import { Diagnostics } from "./Diagnostics"
import { Finder } from "./Finder"
import { Sources } from "./Sources"
import { FitTest } from "./FitTest"
import { AudioOptions } from "./AudioOptions"
import { useState } from "react"
import { RefreshCw } from "lucide-react"
import { hardware } from "../device/variants"
import { devices } from "../device/models"
import type { Device } from "../device/useDevice"
import { Options, Switch } from "./Controls"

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
              <dd>{{ anc: "Contrôle du bruit", eq: "Égaliseur", bass: "Boost Bass" }[sound.control]}</dd>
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
  floatMenu,
  audioVisible,
  device: d,
  theme,
  setTheme,
}: {
  device: Device
  floatMenu: () => void
  audioVisible: boolean
  theme: string
  setTheme: (v: string) => void
}) {
  return (
    <>
      <Options options={["Sombre", "Clair", "Système"]} current={theme} select={setTheme} />
      {typeof navigator.serial?.getPorts === "function" && d.status !== "demo" && (
        <div>
          <Switch label="Reconnexion automatique" value={d.automatic} toggle={d.enableReconnect} />
          <p className="mt-1 text-sm text-soft">
            À l’ouverture ou au retour du Bluetooth, si un seul appareil compatible est autorisé.
          </p>
        </div>
      )}
      {audioVisible && d.hasControls && (
        <>
          <div className="row">
            <div>
              {devices[d.model]} · {hardware(d.model, d.product?.sku)}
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
          {!d.profile.readOnly && (
            <Switch
              label="Faible latence"
              value={d.state.latency}
              toggle={(latency) => d.change({ latency })}
            />
          )}
          {d.profile.dual && !dualRestriction(d.state) && (
            <Switch
              label="Double connexion"
              value={d.state.dual}
              toggle={(dual) => d.change({ dual })}
            />
          )}
          {d.profile.dual && d.state.dual && d.active && !dualRestriction(d.state) && (
            <Sources key={"hosts-" + d.active.id} manager={d.active.session.multipoint} />
          )}
          {d.profile.superMic && <MicOptions device={d} floatMenu={floatMenu} />}
          {d.status === "live" && d.active && (d.model === "B173" || d.model === "B190") && (
            <VoiceMemo key={"memo-" + d.active.id} model={d.model} request={d.state.memoRequest} />
          )}
          <AudioOptions key={d.active?.id ?? d.model} device={d} />
          {d.state.features !== undefined && <ReportedFeatures bits={d.state.features} />}
          {d.status === "live" && d.active && <Finder key={"find-" + d.active.id} device={d} />}
          {d.status === "live" && d.profile.fitTest && <FitTest device={d} />}
          {d.state.leds && <Leds key={"leds-" + (d.active?.id ?? d.model)} device={d} />}
          {d.status === "live" && d.active && <Diagnostics key={"check-" + d.active.id} device={d} />}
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

function MicOptions({ device: d, floatMenu }: { device: Device; floatMenu: () => void }) {
  const [hints, setHints] = useState(localStorage.getItem("callHints") !== "off")
  const [alert, setAlert] = useState(
    localStorage.getItem("callAlert") === "on" && window.Notification?.permission === "granted",
  )
  return (
    <>
      <Switch label="Super Mic du boîtier" value={d.state.mic} toggle={(mic) => d.change({ mic })} />
      {d.state.mic && (
        <Switch
          label="Mode talkie-walkie"
          value={d.state.walkie}
          toggle={(walkie) => {
            d.change({ walkie })
            if (walkie && d.status === "live") floatMenu()
          }}
        />
      )}
      {d.status === "live" && (
        <div className="space-y-2">
          <Switch
            label="Suggestions d’appel"
            value={hints}
            toggle={(value) => {
              localStorage.setItem("callHints", value ? "on" : "off")
              setHints(value)
              window.dispatchEvent(new Event("callhints"))
            }}
          />
          <p className="text-sm text-soft">
            Proposer le talkie-walkie si le navigateur signale un changement d’entrée vers les Ear (3) ou
            leur profil mains libres. L’accès micro peut être nécessaire pour identifier le modèle. Teams
            et Discord ne signalent pas leurs appels à la PWA.
          </p>
          {hints && "Notification" in window && (
            <Switch
              label="Alerte en arrière-plan"
              value={alert}
              toggle={async (value) => {
                if (value && (await Notification.requestPermission()) !== "granted")
                  return d.warn("Les notifications ne sont pas autorisées.")
                localStorage.setItem("callAlert", value ? "on" : "off")
                setAlert(value)
              }}
            />
          )}
          <p className="text-sm text-soft">
            « Appel · suivi micro » active le Super Mic et le talkie-walkie. Le navigateur mesure le son
            sur place, sans enregistrement ni envoi.
          </p>
        </div>
      )}
    </>
  )
}

function ReportedFeatures({ bits }: { bits: number }) {
  const flags: Record<number, string> = {
    1: "Détection de port",
    2: "Mode jeu",
    64: "Google Fast Pair",
    1024: "Décrochage automatique",
    2048: "Reconnexion",
    4096: "Partage de musique",
    8192: "Réduction du bruit",
    32768: "Mode confort",
    131072: "Réduction du bruit du micro",
    1048576: "Volume",
    2097152: "Changement de piste",
  }
  const enabled = Object.entries(flags).filter(([mask]) => bits & Number(mask))
  if (!enabled.length) return null
  return (
    <details className="space-y-3">
      <summary className="cursor-pointer">Fonctions signalées par l’appareil</summary>
      <p className="text-sm text-soft">
        Ces fonctions sont annoncées en Bluetooth. Certaines nécessitent l’application Nothing X.
      </p>
      <ul className="flex flex-wrap gap-2">
        {enabled.map(([id, label]) => (
          <li className="rounded-full bg-tile px-3 py-2 text-xs" key={id}>
            {label}
          </li>
        ))}
      </ul>
    </details>
  )
}
