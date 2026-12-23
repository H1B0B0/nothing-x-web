import { Plus, Watch } from "lucide-react"
import type { Device } from "../device/useDevice"
import type { Watches } from "../device/useWatches"
import { thumbnail } from "../device/images"
import { devices } from "../device/models"

export function DeviceSwitcher({
  device,
  watches,
  add,
}: {
  device: Device
  watches: Watches
  add: () => void
}) {
  const bubble =
    "grid size-10 shrink-0 place-items-center rounded-full bg-tile ring-offset-2 sm:ring-offset-4 ring-offset-page aria-pressed:bg-[#eee] aria-pressed:text-black aria-pressed:ring-2 aria-pressed:ring-accent sm:size-16"
  return (
    <nav
      aria-label="Mes appareils"
      className="flex min-w-0 items-center justify-center gap-1 sm:order-last sm:mb-5 sm:w-full sm:gap-3"
    >
      <div className="flex min-w-0 items-center gap-3 overflow-x-auto p-1.5 [scrollbar-width:none] sm:gap-5 sm:p-2">
        {device.audio.map((item, index) => {
          const label = devices[item.model] + (item.product ? " · " + item.product.color : "")
          const duplicate = device.audio.filter((other) => other.model === item.model).length > 1
          return (
            <button
              key={item.id}
              className={bubble}
              title={label}
              aria-label={label + (duplicate ? " · " + (index + 1) : "")}
              aria-pressed={!watches.active && device.active === item}
              onClick={() => {
                watches.select(null)
                device.switchAudio(item.session)
              }}
            >
              <img
                className="size-7 object-contain sm:size-12"
                src={item.product?.image ?? thumbnail(item.model)}
                alt=""
              />
            </button>
          )
        })}
        {watches.list.map((item) => (
          <button
            key={item.source.id}
            title={item.name}
            aria-label={item.name}
            aria-pressed={watches.active === item}
            onClick={() => watches.select(item.source)}
            className={bubble}
          >
            {item.image ? (
              <img src={item.image} alt="" className="size-7 object-contain sm:size-12" />
            ) : (
              <Watch size={31} strokeWidth={1.6} />
            )}
          </button>
        ))}
      </div>
      <button
        aria-label="Ajouter un appareil"
        title="Ajouter un appareil"
        onClick={add}
        className="round shrink-0 sm:border sm:border-dashed sm:border-soft/50 sm:bg-transparent sm:hover:bg-panel"
      >
        <Plus size={22} />
      </button>
    </nav>
  )
}
