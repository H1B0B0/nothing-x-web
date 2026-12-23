import { dualRestriction } from "../device/settings"
import { ArrowUpRight, Bluetooth, Ear, Hand, Zap } from "lucide-react"
import type { Device } from "../device/useDevice"
import { Toggle } from "./Controls"
import { DeviceCard } from "./DeviceCard"
import { Sound } from "./Sound"

type Props = {
  device: Device
  show: (panel: "model" | "gestures" | "equalizer") => void
}

const shortcut =
  "card flex flex-col justify-between gap-3 text-left enabled:hover:bg-tile max-sm:min-h-28 max-sm:rounded-[26px] max-sm:px-5 max-sm:py-4"

export function Dashboard({ device, show }: Props) {
  const { state, profile } = device
  if (profile.readOnly)
    return (
      <div className="grid gap-4 lg:grid-cols-[1.14fr_1fr]">
        <DeviceCard device={device} open={() => show("model")} />
        <section className="card self-start space-y-5">
          <h2 className="title">Informations</h2>
          <p className="text-sm text-soft">
            Profil expérimental · Lecture seule. Les tirets indiquent les données non communiquées.
          </p>
          {device.status === "live" && (
            <>
              <p>Firmware · {state.firmware || "—"}</p>
              <button className="pill" onClick={device.refresh}>
                Actualiser
              </button>
            </>
          )}
        </section>
      </div>
    )
  const quickSetting = profile.inEar ? "inEar" : "dual"
  const hasGestures = profile.controls.length > 0
  const unavailable = quickSetting === "dual" ? dualRestriction(state) : undefined
  return (
    <div className="grid gap-3 sm:gap-4 lg:grid-cols-[1.14fr_1fr] lg:gap-5">
      <DeviceCard device={device} open={() => show("model")} />
      <Sound device={device} />
      <button
        className="card row text-left enabled:hover:bg-tile max-sm:hidden"
        role="switch"
        aria-checked={!!state[quickSetting]}
        disabled={state[quickSetting] === undefined || !!unavailable}
        onClick={() => device.change({ [quickSetting]: !state[quickSetting] })}
      >
        <div className="flex items-center gap-3 sm:gap-4">
          <span className="grid size-11 shrink-0 place-items-center rounded-full bg-page sm:size-14">
            {quickSetting === "inEar" ? <Ear size={24} /> : <Bluetooth size={24} />}
          </span>
          <div>
            <h2 className="title text-balance hyphens-none max-sm:text-base">
              {quickSetting === "inEar" ? "Détection intra-auriculaire" : "Double connexion"}
            </h2>
            <p className="mt-1 text-sm text-soft max-sm:text-xs">
              {unavailable
                ? unavailable
                : quickSetting === "inEar"
                  ? "Pause automatique au retrait"
                  : "Utiliser deux appareils"}
            </p>
          </div>
        </div>
        <Toggle on={!!state[quickSetting]} />
      </button>
      <section className="grid min-w-0 grid-cols-2 gap-3 sm:gap-4 lg:gap-5">
        <button
          aria-label="Égaliseur"
          onClick={() => show("equalizer")}
          className={shortcut + " sm:hidden"}
        >
          <span className="row w-full">
            <span className="flex h-9 items-center gap-[3px]" aria-hidden="true">
              {[10, 20, 32, 19, 10, 26, 15, 8].map((height, i) => (
                <span
                  key={i}
                  style={{ height }}
                  className={i === 2 ? "w-1 rounded-full bg-accent" : "w-1 rounded-full bg-ink"}
                />
              ))}
            </span>
            <ArrowUpRight size={18} className="text-soft" />
          </span>
          <span className="font-medium tracking-tight">Égaliseur</span>
        </button>
        <button
          disabled={hasGestures && state.speakerGroup?.mode === "party"}
          onClick={() => show(hasGestures ? "gestures" : "model")}
          className={shortcut}
        >
          <span className="row w-full">
            <span className="relative grid size-9 place-items-center">
              <Hand size={28} strokeWidth={1.6} />
              <span className="absolute right-0 top-0 size-2 rounded-full bg-accent" />
            </span>
            <ArrowUpRight size={18} className="text-soft" />
          </span>
          <span className="font-medium tracking-tight">{hasGestures ? "Commandes" : "Appareil"}</span>
        </button>
        <button
          role="switch"
          aria-checked={!!state.latency}
          disabled={state.latency === undefined}
          onClick={() => device.change({ latency: !state.latency })}
          className="card hidden sm:flex flex-col justify-between gap-4 text-left font-medium enabled:hover:bg-tile max-sm:p-5 max-sm:text-sm"
        >
          <span className="row w-full">
            <Zap />
            <Toggle on={!!state.latency} />
          </span>
          Faible latence
        </button>
      </section>
    </div>
  )
}
