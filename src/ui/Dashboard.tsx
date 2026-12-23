import { ArrowUpRight, Ear, Hand, Zap } from "lucide-react"
import type { Device } from "../device/useDevice"
import { Toggle } from "./Controls"
import { DeviceCard } from "./DeviceCard"
import { Sound } from "./Sound"

type Props = {
  device: Device
  show: (panel: "model" | "gestures") => void
}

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
  return (
    <div className="grid gap-4 lg:grid-cols-[1.14fr_1fr] lg:gap-5">
      <DeviceCard device={device} open={() => show("model")} />
      <Sound device={device} />
      <button
        className="card row hover:bg-tile text-left"
        role="switch"
        aria-checked={!!state[quickSetting]}
        disabled={state[quickSetting] === undefined}
        onClick={() => device.change({ [quickSetting]: !state[quickSetting] })}
      >
        <div className="flex items-center gap-4">
          <span className="grid size-14 shrink-0 place-items-center rounded-full bg-page">
            <Ear size={26} />
          </span>
          <div>
            <h2 className="title">
              {quickSetting === "inEar" ? "Détection intra-auriculaire" : "Double connexion"}
            </h2>
            <p className="mt-1 text-sm text-soft">
              {quickSetting === "inEar" ? "Pause automatique au retrait" : "Utiliser deux appareils"}
            </p>
          </div>
        </div>
        <Toggle on={!!state[quickSetting]} />
      </button>
      <section className="grid grid-cols-2 gap-4">
        <button
          onClick={() => show(hasGestures ? "gestures" : "model")}
          className="card flex flex-col gap-4 text-left hover:bg-tile max-sm:p-5"
        >
          <span className="row w-full">
            <Hand />
            <ArrowUpRight size={20} className="text-soft" />
          </span>
          {hasGestures ? "Commandes" : "Appareil"}
        </button>
        <button
          role="switch"
          aria-checked={!!state.latency}
          disabled={state.latency === undefined}
          onClick={() => device.change({ latency: !state.latency })}
          className="card flex flex-col gap-4 text-left hover:bg-tile max-sm:p-5"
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
