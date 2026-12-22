import { photo } from "../device/images"
import { Bluetooth, BluetoothConnected, ChevronDown, LoaderCircle } from "lucide-react"
import { devices } from "../device/models"
import type { Device } from "../device/useDevice"
import { Gauge } from "./Graphics"
import { Matrix } from "./Matrix"

export function DeviceCard({
  device: d,
  black,
  open,
}: {
  device: Device
  black: boolean
  open: () => void
}) {
  const { model, state, status } = d
  const live = status === "live"
  const pending = status === "connecting"
  const name = devices[model]

  return (
    <section className="card product relative isolate flex min-h-[440px] min-w-0 flex-col justify-between overflow-hidden text-[#121213] max-sm:p-5 sm:min-h-[530px]">
      <div className="dots absolute inset-0 -z-10" />
      <div className="row">
        <div className="min-w-0">
          <button
            aria-label={"Appareil · " + name}
            onClick={open}
            className="flex max-w-full items-center gap-2 text-left"
          >
            {["B173", "B155", "B181"].includes(model) ? (
              <span className="max-sm:[&>svg]:h-6 max-sm:[&>svg]:w-auto max-[370px]:[&>svg]:h-4!">
                <Matrix text={name} height={30} />
              </span>
            ) : (
              <span className="text-xl font-medium leading-tight tracking-tight sm:text-2xl">
                {name}
              </span>
            )}
            <ChevronDown className="shrink-0" size={18} />
          </button>
          <p className="mt-2 flex items-center gap-2 text-sm text-black/65" role="status">
            <span className={"size-2 rounded-full " + (live ? "bg-green-700" : "bg-accent")} />
            {live ? "Connecté" : pending ? "Connexion…" : "Mode démo"}
          </p>
        </div>
        <button
          onClick={live ? d.disconnect : d.connect}
          disabled={pending}
          className="flex h-11 shrink-0 items-center gap-2 rounded-full bg-[#151516] px-3 text-[13px] font-medium text-white hover:bg-black sm:px-5 sm:text-sm"
        >
          {pending ? (
            <LoaderCircle className="animate-spin" size={18} />
          ) : live ? (
            <BluetoothConnected size={18} />
          ) : (
            <Bluetooth size={18} />
          )}
          {live ? "Déconnecter" : "Connecter"}
        </button>
      </div>
      <img
        src={photo(model, black)}
        alt={model === "B173" ? "Ear (3) " + (black ? "noirs" : "blancs") + " dans leur boîtier" : name}
        className={
          "mx-auto my-6 h-[235px] max-w-full object-contain sm:h-[310px] " +
          (["B164", "B163"].includes(model) ? "mix-blend-multiply" : "drop-shadow-[0_20px_16px_#0003]")
        }
      />
      <div className="flex justify-around border-t border-black/10 pt-5">
        {(d.profile.stereo ? [6] : [2, 3, 4]).map((id) => (
          <Gauge key={id} id={id} cell={state.battery?.[id]} />
        ))}
      </div>
    </section>
  )
}
