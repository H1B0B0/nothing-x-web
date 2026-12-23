import { ChevronRight, LoaderCircle, Plus } from "lucide-react"
import { Orbit } from "./Graphics"
import { devices } from "../device/models"
import { photo } from "../device/images"
import type { Device } from "../device/useDevice"

function ProductIllustration() {
  return (
    <div
      aria-hidden
      className="relative isolate aspect-[6/5] w-full max-w-[min(530px,48svh)] max-sm:w-[103%] max-sm:max-w-[min(103%,49svh)] select-none lg:order-last lg:max-w-[min(640px,85svh)]"
    >
      <div className="absolute inset-0 rounded-full bg-[radial-gradient(circle,var(--ink)_0.9px,transparent_1.2px)] bg-size-[10px_10px] opacity-20 mask-radial-[50%_50%] mask-radial-from-25% mask-radial-to-100%" />
      <div className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse,var(--ink),transparent_68%)] opacity-10 sm:hidden" />
      <Orbit />
      <img
        alt=""
        src={photo("B170")}
        className="absolute top-[11%] left-[26%] h-[76%] w-[48%] max-sm:top-[6%] max-sm:left-[23%] max-sm:h-[88%] max-sm:w-[54%] -rotate-15 object-contain drop-shadow-2xl"
      />
      <img
        alt=""
        src="/variants/D398-orange.webp"
        className="absolute top-[45%] left-0 h-[38%] w-[30%] max-sm:top-[57%] max-sm:w-[28%] rotate-[17deg] object-contain drop-shadow-xl"
      />
      <img
        alt=""
        src={photo("B155")}
        className="absolute top-[17%] right-[6%] h-[31%] w-[20%] max-sm:right-[3%] rotate-[30deg] object-contain drop-shadow-xl"
      />
    </div>
  )
}

export function Disconnected({
  installed,
  device,
  add,
}: {
  installed: boolean
  device: Device
  add: () => void
}) {
  const pending = device.status === "connecting"
  const detected = device.detected
  const progress = device.progress
  const heading = device.choosing
    ? "Choix de l’appareil…"
    : pending
      ? "Connexion en cours…"
      : detected
        ? "Appareil Bluetooth détecté"
        : "Aucun appareil connecté"
  const description = device.choosing
    ? "Sélectionnez " + devices[device.model] + " dans la fenêtre du navigateur."
    : pending
      ? progress?.opened
        ? devices[device.model] + " · En attente d’une réponse…"
        : devices[device.model] + " · Ouverture de la connexion Bluetooth…"
      : detected
        ? "Un appareil Nothing ou CMF déjà autorisé est disponible. Confirmez son modèle."
        : navigator.serial
          ? "Activez le Bluetooth pour retrouver vos appareils Nothing et CMF."
          : "Pour connecter un appareil audio, essayez Chrome sur Android ou sur ordinateur."
  return (
    <section
      data-welcome
      className="flex min-h-[calc(100svh-8rem)] max-sm:min-h-[calc(100svh-6rem-env(safe-area-inset-top)-env(safe-area-inset-bottom))] max-sm:justify-evenly max-sm:gap-4 max-sm:pb-[3svh] flex-col items-center justify-center gap-6 pb-[6svh] text-center lg:grid lg:grid-cols-[.9fr_1.1fr] lg:gap-0 lg:pb-[10svh] lg:text-left"
    >
      {pending ? (
        <div className="grid aspect-[6/5] w-full max-w-[min(530px,48svh)] place-items-center lg:order-last lg:max-w-[min(640px,85svh)]">
          <img
            alt=""
            src={device.product?.image ?? photo(device.model)}
            className="h-[min(54vw,30svh)] object-contain motion-safe:animate-pulse lg:h-[min(32vw,48svh)]"
          />
        </div>
      ) : (
        <ProductIllustration />
      )}
      <div className="flex flex-col items-center max-sm:w-full lg:items-start">
        <h1
          className="text-[clamp(2.15rem,6vw,3rem)] max-sm:text-[clamp(2rem,9.7vw,2.85rem)] leading-[1.03] font-medium tracking-[-.05em] text-balance lg:text-[clamp(3.75rem,5.5vw,4.4rem)]"
          aria-live="polite"
        >
          {heading}
        </h1>
        <p className="mt-4 max-w-md text-base max-sm:mt-3 max-sm:max-w-72 max-sm:text-[15px] leading-relaxed text-balance text-soft lg:mt-6 lg:max-w-[24rem] lg:text-lg">
          {description}
        </p>
        {device.failure && (
          <div className="mt-4 max-w-md rounded-3xl bg-panel px-5 py-3 text-sm text-soft">
            <p role="alert" className="mb-1 font-medium text-ink">
              {device.failure}
            </p>
            {progress && (
              <p className="tabular-nums">
                {progress.opened ? "Port ouvert" : "Port non ouvert"} · {progress.sent} envois ·{" "}
                {progress.bytes} octets reçus · {progress.frames} trames
              </p>
            )}
            <p className="mt-2">
              Fermez les autres applications de contrôle, y compris sur le téléphone. Reconnectez les
              écouteurs en Bluetooth puis sélectionnez-les à nouveau.
            </p>
            <button type="button" className="pill mt-3 bg-ink text-page" onClick={device.chooseAnother}>
              Resélectionner dans le navigateur
            </button>
          </div>
        )}
        {pending ? (
          <button className="pill mt-8 flex items-center gap-2" onClick={device.disconnect}>
            <LoaderCircle size={18} className="animate-spin" />
            Annuler
          </button>
        ) : (
          <div className="mt-7 flex flex-col items-center gap-2 max-sm:mt-[5svh] max-sm:w-full max-sm:max-w-[25rem] max-sm:px-2 sm:flex-row lg:mt-9 lg:gap-4">
            <button
              className="flex min-h-14 items-center justify-center gap-2 rounded-full bg-ink px-8 font-medium max-sm:w-full text-page hover:opacity-85"
              onClick={add}
            >
              <Plus size={21} strokeWidth={2} />
              {detected ? "Confirmer le modèle" : "Ajouter un appareil"}
            </button>
            {!installed && (
              <button
                className="group flex items-center gap-1 rounded-full px-3 py-3 text-sm text-soft hover:text-ink"
                onClick={device.startDemo}
              >
                Essayer la démo
                <ChevronRight size={16} className="transition-transform group-hover:translate-x-1" />
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  )
}
