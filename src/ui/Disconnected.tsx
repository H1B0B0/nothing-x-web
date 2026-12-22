import { ChevronRight, LoaderCircle, Plus } from "lucide-react"
import { devices } from "../device/models"
import { photo } from "../device/images"
import type { Device } from "../device/useDevice"

function ProductIllustration() {
  return (
    <div aria-hidden className="relative aspect-[2/1] w-full max-w-[min(680px,77svh)] select-none">
      <svg className="absolute inset-0 size-full text-ink" viewBox="0 0 680 340" fill="none">
        <g
          stroke="currentColor"
          strokeLinecap="round"
          strokeWidth="2.5"
          strokeDasharray=".01 9"
          opacity=".22"
        >
          <ellipse cx="340" cy="170" rx="316" ry="127" transform="rotate(-9 340 170)" />
          <ellipse cx="340" cy="170" rx="258" ry="154" transform="rotate(10 340 170)" opacity=".55" />
        </g>
        <circle cx="87" cy="273" r="5" fill="var(--color-accent)" />
        <circle cx="500" cy="36" r="4" fill="currentColor" />
      </svg>
      <img
        alt=""
        src={photo("B170", false)}
        className="absolute top-[8%] left-[28%] h-[82%] w-[44%] rotate-[-12deg] object-contain drop-shadow-2xl"
      />
      <img
        alt=""
        src={photo("B172", false)}
        className="absolute top-[38%] left-[11%] h-[38%] w-[22%] rotate-[-18deg] object-contain drop-shadow-xl"
      />
      <img
        alt=""
        src={photo("B155", false)}
        className="absolute top-[23%] right-[11%] h-[43%] w-[20%] rotate-[23deg] object-contain drop-shadow-xl"
      />
    </div>
  )
}

export function Disconnected({
  installed,
  device,
  add,
  black,
}: {
  installed: boolean
  device: Device
  add: () => void
  black: boolean
}) {
  const pending = device.status === "connecting"
  const available = !!navigator.serial
  return (
    <section
      data-welcome
      className="flex min-h-[calc(100svh-8rem)] flex-col items-center justify-center pb-[6svh] text-center"
    >
      {pending ? (
        <div className="grid aspect-[2/1] w-full max-w-[min(680px,77svh)] place-items-center">
          <img
            alt=""
            src={photo(device.model, black)}
            className="h-[min(40vw,25svh)] object-contain motion-safe:animate-pulse"
          />
        </div>
      ) : (
        <ProductIllustration />
      )}
      <h1
        className="mt-6 text-[clamp(2rem,4vw,3rem)] leading-[1.08] font-medium tracking-[-.045em] text-balance"
        aria-live="polite"
      >
        {pending ? "Connexion en cours…" : "Aucun appareil connecté"}
      </h1>
      <p className="mt-4 max-w-md text-base leading-relaxed text-balance text-soft">
        {pending
          ? "Sélectionnez " +
            devices[device.model] +
            " dans le navigateur, puis attendez la réponse de l’appareil."
          : available
            ? "Ajoutez vos écouteurs ou votre casque Nothing ou CMF pour accéder à vos réglages."
            : "Pour connecter un appareil audio, essayez Chrome sur Android ou sur ordinateur."}
      </p>
      {pending ? (
        <button className="pill mt-8 flex items-center gap-2" onClick={device.disconnect}>
          <LoaderCircle size={18} className="animate-spin" />
          Annuler
        </button>
      ) : (
        <>
          <button
            className="mt-8 flex min-h-14 items-center justify-center gap-2 rounded-full bg-ink px-8 font-medium text-page hover:opacity-85"
            onClick={add}
          >
            <Plus size={21} strokeWidth={2} />
            Ajouter un appareil
          </button>
          {!installed && (
            <button
              className="mt-3 flex items-center gap-1 rounded-full px-4 py-3 text-sm text-soft hover:text-ink"
              onClick={device.startDemo}
            >
              Essayer la démo
              <ChevronRight size={16} />
            </button>
          )}
        </>
      )}
    </section>
  )
}
