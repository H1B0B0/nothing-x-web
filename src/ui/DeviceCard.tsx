import { photo } from "../device/images"
import { BluetoothOff, ChevronDown, X } from "lucide-react"
import { devices } from "../device/models"
import type { Device } from "../device/useDevice"
import { Gauge, ProductStage } from "./Graphics"
import { Matrix } from "./Matrix"

export function DeviceCard({ device: d, open }: { device: Device; open: () => void }) {
  const { model, state, status } = d
  const live = status === "live"
  const name = devices[model]

  return (
    <section className="card product relative isolate flex min-w-0 flex-col justify-between gap-2 overflow-hidden text-[#121213] max-sm:rounded-none max-sm:bg-none! max-sm:bg-transparent! max-sm:p-0 max-sm:pb-2 max-sm:text-ink sm:min-h-[530px]">
      <div className="dots absolute inset-0 -z-10 opacity-60 max-sm:hidden" />
      <div className="row relative max-sm:justify-center max-sm:px-11">
        <div className="min-w-0 max-sm:text-center">
          <button
            aria-label={"Appareil · " + name}
            onClick={open}
            className="group flex min-h-8 max-w-full items-center gap-2 text-left max-sm:mx-auto max-sm:text-center"
          >
            {["B173", "B155", "B181"].includes(model) ? (
              <span className="max-sm:[&>svg]:h-[22px] max-sm:[&>svg]:w-auto">
                <Matrix text={name} height={30} />
              </span>
            ) : (
              <span className="text-[24px] font-medium leading-tight tracking-tight sm:text-2xl">
                {name}
              </span>
            )}
            <ChevronDown
              className="shrink-0 max-sm:text-soft transition-transform group-hover:translate-y-0.5"
              size={18}
            />
          </button>
          <p
            className="mt-1 flex items-center gap-2 text-sm text-black/70 max-sm:justify-center max-sm:text-[13px] max-sm:text-soft sm:mt-2"
            role="status"
          >
            <span
              className={
                "size-2 shrink-0 rounded-full " +
                (live ? "bg-green-700 max-sm:bg-emerald-500" : "bg-accent")
              }
            />
            {live ? "Connecté" : "Mode démo"}
            {live && d.product && " · " + d.product.color}
          </p>
        </div>
        <button
          aria-label={live ? "Déconnecter" : "Quitter la démo"}
          onClick={d.disconnect}
          className="flex h-11 shrink-0 items-center gap-2 rounded-full bg-[#151516] px-4 text-[13px] font-medium text-white hover:bg-black max-sm:absolute max-sm:right-0 max-sm:top-1 max-sm:size-11 max-sm:justify-center max-sm:bg-transparent max-sm:p-0 max-sm:text-soft sm:px-5 sm:text-sm"
        >
          {live ? <BluetoothOff size={18} /> : <X size={18} />}
          <span className="max-sm:sr-only">{live ? "Déconnecter" : "Quitter la démo"}</span>
        </button>
      </div>
      <ProductStage
        src={d.product?.image ?? photo(model)}
        alt={d.product ? name + " · " + d.product.color : name}
      />
      <div className="flex justify-around sm:border-t sm:border-black/10 sm:pt-5">
        {d.profile.batteryIds.map((id) => (
          <Gauge key={id} id={id} cell={state.battery?.[id]} />
        ))}
      </div>
    </section>
  )
}
