import { useEffect, useRef } from "react"
import { Sun, Moon, Settings2, Download, X } from "lucide-react"
import { useWatches } from "./device/useWatches"
import { WatchDashboard } from "./ui/Watch"
import { DeviceSwitcher } from "./ui/DeviceSwitcher"
import { useDevice } from "./device/useDevice"
import { Modal } from "./ui/Controls"
import { Equalizer } from "./ui/Sound"
import { CustomEq } from "./ui/AudioOptions"
import { Dashboard } from "./ui/Dashboard"
import { Disconnected } from "./ui/Disconnected"
import { Install, useInstallation } from "./ui/Install"
import { Matrix } from "./ui/Matrix"
import { PullToRefresh } from "./ui/PullToRefresh"
import { MiniPlayer } from "./ui/MiniPlayer"
import { DevicePicker } from "./ui/DevicePicker"
import { Gestures } from "./ui/Gestures"
import { Settings } from "./ui/Settings"
import { useAppearance } from "./ui/useAppearance"
import { usePanels } from "./ui/usePanels"

export function App() {
  const app = useInstallation()
  const watches = useWatches()
  const watch = watches.active
  const device = useDevice(() => watches.select(null), !!watch)
  const floatMenu = useRef<() => void>(null)
  const canSwitch = !!(device.audio.length || watches.list.length) && device.status !== "connecting"
  const { notice, status } = device
  const { light, theme, setTheme } = useAppearance()
  const { panel, title, show, close, modelLink } = usePanels(device)
  useEffect(() => {
    if (status === "disconnected" && !watch && watches.list.length)
      watches.select(watches.list[0].source)
  }, [status, watch, watches.list, watches.select])
  useEffect(() => {
    if (app.installed && status === "demo") device.disconnect()
  }, [app.installed, status])
  return (
    <main className="mx-auto max-w-[1192px] px-4 pb-6 sm:px-8 sm:pb-8">
      {(watch || !device.hasControls) && (
        <div className="app-title items-center justify-center text-xs text-soft">Nothing X Web</div>
      )}
      <header className="flex items-center justify-between max-sm:min-h-[72px] max-sm:gap-2 sm:flex-wrap">
        <div
          className={
            "flex items-center gap-3 sm:h-28 max-[340px]:[&_svg]:max-w-[108px] " +
            (canSwitch ? "max-sm:hidden" : "")
          }
        >
          <div className="max-sm:[&>svg]:h-[17px] max-sm:[&>svg]:w-auto">
            <Matrix text="NOTHING X" height={20} />
          </div>
          <span className="hidden rounded-full border border-soft/50 px-2 py-0.5 font-mono text-[11px] sm:block">
            WEB
          </span>
        </div>
        {canSwitch && <DeviceSwitcher device={device} watches={watches} add={() => show("model")} />}
        <div className="flex shrink-0 items-center gap-0.5 sm:gap-2">
          {!app.installed && (
            <button
              aria-label="Installer"
              onClick={() => {
                show("install")
                if (app.state === "ready") void app.install()
              }}
              className="round max-sm:bg-transparent sm:w-auto sm:gap-2 sm:px-5"
            >
              <Download size={18} />
              <span className="hidden text-sm font-medium sm:block">Installer</span>
            </button>
          )}
          {!watch && device.hasControls && (
            <MiniPlayer
              floatMenu={floatMenu}
              key={device.active?.id ?? device.model}
              device={device}
              light={light}
              quick={panel === "quick"}
              open={() => show("quick")}
              close={close}
            />
          )}
          <button
            aria-label={light ? "Thème sombre" : "Thème clair"}
            className="round max-sm:hidden"
            onClick={() => setTheme(light ? "Sombre" : "Clair")}
          >
            {light ? <Moon size={20} /> : <Sun size={20} />}
          </button>
          <a
            href="https://github.com/H1B0B0/nothing-x-web"
            className="round bg-transparent hover:bg-panel max-sm:opacity-70"
            aria-label="Nothing X Web sur GitHub"
            title="Voir le dépôt GitHub"
            target="_blank"
            rel="noopener noreferrer"
          >
            <img src="/github.svg" alt="" width={20} height={20} className={light ? "" : "invert"} />
          </a>
          <button aria-label="Réglages" onClick={() => show("settings")} className="round">
            <Settings2 size={20} />
          </button>
        </div>
      </header>
      {app.running && !panel && status !== "connecting" && (watch || device.active) && (
        <PullToRefresh
          key={watch ? "pull-watch-" + watch.source.id : "pull-audio-" + device.active?.id}
          refresh={watch ? () => watches.refresh(watch.source) : device.refresh}
        />
      )}
      {app.updates.status === "ready" && status !== "connecting" && (
        <button
          className="row mb-4 w-full gap-3 rounded-3xl bg-panel px-5 py-4 text-left text-sm"
          onClick={() => show("install")}
        >
          <span className="flex items-center gap-3">
            <span className="size-2 rounded-full bg-accent" />
            Mise à jour prête
          </span>
          <span className="text-soft">Voir</span>
        </button>
      )}
      {watch && status !== "connecting" ? (
        <WatchDashboard
          key={watch.source.id}
          watch={watch}
          watches={watches}
          audio={device.audio}
          automatic={device.automatic}
        />
      ) : !device.hasControls ? (
        <Disconnected installed={app.installed} device={device} add={() => show("model")} />
      ) : (
        <Dashboard key={device.active?.id} device={device} show={show} />
      )}
      {panel && (panel !== "quick" || watch) && (
        <Modal wide={panel === "model"} key={modelLink ?? panel} title={title} close={close}>
          {panel === "quick" && watch && (
            <button
              className="pill w-full"
              onClick={() => {
                void watches.refresh(watch.source)
                close()
              }}
            >
              Actualiser {watch.name}
            </button>
          )}
          {panel === "model" && (
            <DevicePicker
              modelLink={modelLink}
              device={device}
              addWatch={async (signal, target, choice, onSelected) => {
                await watches.add(signal, target, choice, onSelected)
                if (!signal.aborted) {
                  if (device.status === "demo") device.disconnect()
                  close()
                }
              }}
            />
          )}
          {panel === "settings" && (
            <>
              <Settings
                floatMenu={() => floatMenu.current?.()}
                audioVisible={!watch}
                device={device}
                theme={theme}
                setTheme={setTheme}
              />
              <button className="pill w-full" onClick={() => show("install")}>
                {app.installed ? "État de l’application" : "Installation et accès hors ligne"}
              </button>
            </>
          )}
          {panel === "equalizer" && (
            <>
              <Equalizer device={device} />
              <CustomEq device={device} />
            </>
          )}
          {panel === "gestures" && <Gestures device={device} />}
          {panel === "install" && <Install app={app} />}
          {notice && (
            <p role="alert" className="text-sm">
              {notice}
            </p>
          )}
        </Modal>
      )}
      {notice && !panel && (
        <div
          role="alert"
          className="row fixed bottom-5 left-1/2 w-[min(94%,490px)] -translate-x-1/2 rounded-2xl bg-ink px-5 py-4 text-sm text-page shadow-xl"
        >
          {notice}
          <button onClick={() => device.warn("")} aria-label="Fermer">
            <X size={20} />
          </button>
        </div>
      )}
    </main>
  )
}
