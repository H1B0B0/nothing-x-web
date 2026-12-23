import { dualRestriction } from "../device/settings"
import { VoiceMemo } from "./VoiceMemo"
import { Diagnostics } from "./Diagnostics"
import { Finder } from "./Finder"
import { Sources } from "./Sources"
import { FitTest } from "./FitTest"
import { AudioOptions } from "./AudioOptions"
import { useEffect, useState } from "react"
import { ArrowUpRight, ChevronDown, MonitorSmartphone, Moon, RefreshCw, Sun } from "lucide-react"
import { thumbnail } from "../device/images"
import { hardware } from "../device/variants"
import { devices } from "../device/models"
import type { Device } from "../device/useDevice"
import { Switch } from "./Controls"

function Leds({ device: d }: { device: Device }) {
  const [draft, set] = useState<string[]>()
  const leds = draft ?? d.state.leds!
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
      <button
        className="pill"
        onClick={() => {
          d.change({ leds })
          set(undefined)
        }}
      >
        Appliquer les couleurs
      </button>
    </div>
  )
}

function BluetoothTimings({ connection, sound }: Device["timings"]) {
  return (
    <details className="text-sm">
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

const appearances = [
  ["Sombre", Moon],
  ["Clair", Sun],
  ["Système", MonitorSmartphone],
] as const

// Keep the native disclosure behaviour and align all settings in each group.
const settingsGroup = [
  "divide-y divide-soft/15 rounded-3xl bg-tile/65 px-4 text-[15px] empty:hidden",
  "[&>[role=switch]]:min-h-13 [&>[role=switch]]:py-3",
  "[&>details]:rounded-none [&>details]:bg-transparent [&>details]:p-0 [&>details[open]]:pb-4",
  "[&_summary]:flex [&_summary]:min-h-13 [&_summary]:cursor-pointer [&_summary]:items-center [&_summary]:justify-between [&_summary]:gap-3 [&_summary]:text-[15px] [&_summary]:font-normal",
  "[&_summary]:after:mr-1 [&_summary]:after:size-2 [&_summary]:after:shrink-0 [&_summary]:after:-rotate-45 [&_summary]:after:border-r-[1.5px] [&_summary]:after:border-b-[1.5px] [&_summary]:after:border-soft [&_details[open]>summary]:after:rotate-45",
].join(" ")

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
  const dual = d.profile.dual && !dualRestriction(d.state)
  const showAudio = audioVisible && d.hasControls
  const revision = hardware(d.model, d.product?.sku)
  const ear3 = showAudio && d.status === "live" && revision === "B173" ? d.active?.session : undefined
  useEffect(() => {
    ear3?.readCaseVersion()
  }, [ear3])
  return (
    <>
      {showAudio && (
        <div className="space-y-5">
          <div className="row">
            <img
              className="size-14 shrink-0 object-contain"
              src={d.product?.image ?? thumbnail(d.model)}
              alt=""
            />
            <div className="min-w-0 flex-1">
              <h3 className="text-xl font-medium leading-tight tracking-tight">{devices[d.model]}</h3>
              <p className="mt-1 text-[13px] text-soft">
                {revision}
                {d.status === "demo"
                  ? " · Mode démo"
                  : d.state.firmware && " · Firmware " + d.state.firmware}
              </p>
              {ear3 && d.state.caseVersion && (
                <p className="mt-1 text-[13px] text-soft">
                  Boîtier {d.state.caseVersion.box}
                  {d.state.caseVersion.mcu && " · MCU " + d.state.caseVersion.mcu}
                </p>
              )}
            </div>
            {d.status === "live" && (
              <button
                aria-label="Actualiser"
                className="round shrink-0 bg-tile"
                onClick={() => {
                  d.refresh()
                  ear3?.readCaseVersion()
                }}
              >
                <RefreshCw size={18} />
              </button>
            )}
          </div>
          <div className={settingsGroup}>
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
            {dual && (
              <Switch
                label="Double connexion"
                value={d.state.dual}
                toggle={(dual) => d.change({ dual })}
              />
            )}
            {dual && d.state.dual && d.active && (
              <Sources key={"hosts-" + d.active.id} manager={d.active.session.multipoint} />
            )}
          </div>
          <div className="empty:hidden has-[>section>h3:only-child]:hidden [&>section]:border-0 [&>section]:pt-0 [&_[role=switch]]:min-h-11">
            <AudioOptions key={d.active?.id ?? d.model} device={d} />
          </div>
          {d.profile.superMic && <MicOptions device={d} floatMenu={floatMenu} />}
          {d.status === "live" && d.active && (d.model === "B173" || d.model === "B190") && (
            <VoiceMemo key={"memo-" + d.active.id} model={d.model} request={d.state.memoRequest} />
          )}
          {d.status === "live" && d.profile.fitTest && <FitTest device={d} />}
          {d.state.leds && <Leds key={"leds-" + (d.active?.id ?? d.model)} device={d} />}
          <div className={settingsGroup}>
            {d.status === "live" && d.active && <Finder key={"find-" + d.active.id} device={d} />}
            {d.state.features !== undefined && <ReportedFeatures bits={d.state.features} />}
            {d.status === "live" && d.active && <Diagnostics key={"check-" + d.active.id} device={d} />}
            {d.status === "live" && <BluetoothTimings {...d.timings} />}
          </div>
        </div>
      )}
      <section
        aria-label="Application"
        className={showAudio ? "space-y-4 border-t border-soft/15 pt-5" : "space-y-4"}
      >
        <h3 className="font-medium">Apparence</h3>
        <div className="grid grid-cols-3 gap-1 rounded-[22px] bg-page p-1">
          {appearances.map(([label, Icon]) => (
            <button
              key={label}
              aria-pressed={label === theme}
              onClick={() => setTheme(label)}
              className="flex min-h-16 flex-col items-center justify-center gap-1 rounded-[18px] text-[13px] font-medium text-soft aria-pressed:bg-ink aria-pressed:text-page sm:min-h-11 sm:flex-row sm:gap-2"
            >
              <Icon size={18} aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>
        {(typeof navigator.serial?.getPorts === "function" ||
          typeof navigator.bluetooth?.getDevices === "function") &&
          d.status !== "demo" && (
            <div className="[&>button]:min-h-11">
              <Switch label="Reconnexion automatique" value={d.automatic} toggle={d.enableReconnect} />
              <p className="mt-1 text-[13px] leading-relaxed text-soft">
                Retrouve les appareils déjà autorisés quand le navigateur peut les identifier après un
                rechargement.
              </p>
            </div>
          )}
      </section>
      <footer className="text-[13px] leading-relaxed text-soft">
        <p>
          Application indépendante. Vos préférences restent sur cet appareil. Les fonctions
          expérimentales varient selon le firmware.
        </p>
        <a
          className="inline-flex min-h-11 items-center gap-2 font-medium text-ink"
          href="https://github.com/H1B0B0/nothing-x-web"
          target="_blank"
          rel="noopener noreferrer"
        >
          Code source et crédits <ArrowUpRight size={16} aria-hidden="true" />
        </a>
      </footer>
    </>
  )
}

function MicOptions({ device: d, floatMenu }: { device: Device; floatMenu: () => void }) {
  const [hints, setHints] = useState(localStorage.getItem("callHints") !== "off")
  const [alert, setAlert] = useState(
    localStorage.getItem("callAlert") === "on" && window.Notification?.permission === "granted",
  )
  return (
    <section className="space-y-3">
      <h3 className="font-medium">Appels</h3>
      <div className={settingsGroup}>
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
          <>
            <Switch
              label="Suggestions d’appel"
              value={hints}
              toggle={(value) => {
                localStorage.setItem("callHints", value ? "on" : "off")
                setHints(value)
                window.dispatchEvent(new Event("callhints"))
              }}
            />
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
          </>
        )}
      </div>
      {d.status === "live" && (
        <details className="group text-[13px] leading-relaxed text-soft">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2">
            Quand le talkie-walkie est-il proposé ?
            <ChevronDown size={16} aria-hidden="true" className="shrink-0 group-open:rotate-180" />
          </summary>
          <p>
            Quand le navigateur détecte le passage au micro des Ear (3) ou au profil mains libres.
            L’accès au micro peut être nécessaire. Teams et Discord ne signalent pas leurs appels à la
            PWA.
          </p>
          <p className="mt-2">
            « Appel · suivi micro » active le Super Mic et le talkie-walkie. Le son est mesuré sur cet
            appareil, sans enregistrement ni envoi.
          </p>
        </details>
      )}
    </section>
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
    <details className="space-y-3 text-sm">
      <summary className="cursor-pointer font-medium">Fonctions signalées par l’appareil</summary>
      <p className="text-sm text-soft">
        Ces fonctions sont annoncées en Bluetooth. Certaines nécessitent l’application Nothing X.
      </p>
      <ul className="flex flex-wrap gap-2">
        {enabled.map(([id, label]) => (
          <li className="rounded-full bg-panel px-3 py-2 text-xs" key={id}>
            {label}
          </li>
        ))}
      </ul>
    </details>
  )
}
