import { useEffect, useState } from "react"
import { Sun, Moon, Settings2, Download, Hand, Zap, X, ArrowUpRight } from "lucide-react"
import { Matrix } from "./ui/Matrix"
import { useDevice } from "./device/useDevice"
import { Modal, Toggle } from "./ui/Controls"
import { DeviceCard } from "./ui/DeviceCard"
import { Sound } from "./ui/Sound"
import { Models, Settings, Gestures, Install } from "./ui/Settings"

import { useTalk } from "./talk/useTalk"
import { TalkCard, TalkPanel } from "./talk/Talk"
const titles = {
  model: "Appareil",
  settings: "Réglages",
  gestures: "Commandes",
  talk: "Push-to-talk",
  install: "Installation",
}
type Panel = keyof typeof titles
function shortcut() {
  const key = location.hash.slice(1)
  return Object.hasOwn(titles, key) ? (key as Panel) : null
}
export function App() {
  const device = useDevice()
  const [black, color] = useState(localStorage.getItem("color") === "black")
  const [theme, setTheme] = useState(localStorage.getItem("theme") || "Sombre")
  const [light, setLight] = useState(false)
  const [panel, show] = useState<Panel | null>(shortcut)
  const talk = useTalk(device, !!panel)
  const { state, notice, status } = device
  useEffect(() => {
    const media = matchMedia("(prefers-color-scheme:light)")
    function paint() {
      const value = theme === "Clair" || (theme === "Système" && media.matches)
      setLight(value)
      document.documentElement.classList.toggle("light", value)
      document
        .querySelector("meta[name=theme-color]")
        ?.setAttribute("content", value ? "#eeeeef" : "#0b0b0c")
    }
    paint()
    localStorage.setItem("theme", theme)
    media.addEventListener("change", paint)
    return () => media.removeEventListener("change", paint)
  }, [theme])
  useEffect(() => {
    localStorage.setItem("color", black ? "black" : "white")
  }, [black])
  useEffect(() => {
    const navigate = () => show(shortcut())
    window.addEventListener("hashchange", navigate)
    return () => window.removeEventListener("hashchange", navigate)
  }, [])
  function close() {
    show(null)
    if (location.hash) history.replaceState(null, "", location.pathname)
  }
  useEffect(() => {
    if (status === "connecting") close()
  }, [status])
  return (
    <main className="mx-auto max-w-[1192px] px-4 pb-8 sm:px-8">
      <header className="row h-22 sm:h-28">
        <div className="flex items-center gap-3 max-[370px]:gap-1 max-[370px]:[&>svg]:h-4 max-[370px]:[&>svg]:w-auto">
          <Matrix text="NOTHING X" height={20} />
          <span className="rounded-full border border-soft/50 max-[380px]:hidden px-2 py-0.5 font-mono text-[11px]">
            WEB
          </span>
        </div>
        <div className="flex items-center gap-2 max-[370px]:gap-1">
          {!matchMedia("(display-mode:standalone)").matches && (
            <button
              aria-label="Installer"
              onClick={() => show("install")}
              className="round sm:w-auto sm:gap-2 sm:px-5"
            >
              <Download size={18} />
              <span className="hidden text-sm font-medium sm:block">Installer</span>
            </button>
          )}
          <button
            aria-label={light ? "Thème sombre" : "Thème clair"}
            className="round"
            onClick={() => setTheme(light ? "Sombre" : "Clair")}
          >
            {light ? <Moon size={20} /> : <Sun size={20} />}
          </button>
          <button aria-label="Réglages" onClick={() => show("settings")} className="round">
            <Settings2 size={20} />
          </button>
        </div>
      </header>
      <div className="grid gap-4 lg:grid-cols-[1.14fr_1fr] lg:gap-5">
        <DeviceCard device={device} black={black} open={() => show("model")} />
        <Sound device={device} />
        <TalkCard talk={talk} open={() => show("talk")} />
        <section className="grid grid-cols-2 gap-4">
          <button
            onClick={() => show("gestures")}
            className="card flex flex-col gap-4 text-left hover:bg-tile max-sm:p-5"
          >
            <span className="row w-full">
              <Hand />
              <ArrowUpRight size={20} className="text-soft" />
            </span>
            Commandes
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
      {panel && (
        <Modal key={panel} title={titles[panel]} close={close}>
          {panel === "model" && <Models device={device} black={black} color={color} />}
          {panel === "settings" && <Settings device={device} theme={theme} setTheme={setTheme} />}
          {panel === "gestures" && <Gestures device={device} />}
          {panel === "install" && <Install />}
          {panel === "talk" && <TalkPanel device={device} talk={talk} />}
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
