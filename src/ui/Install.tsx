import { useEffect, useState, useSyncExternalStore } from "react"
import { useUpdates } from "./useUpdates"
import { Check, Download, Laptop, RefreshCw, Smartphone } from "lucide-react"

type Prompt = Event & {
  prompt: () => Promise<unknown>
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>
}
type Status = "help" | "ready" | "prompting" | "accepted" | "dismissed" | "installed" | "error"
const appWindow = matchMedia("(display-mode: standalone), (display-mode: window-controls-overlay)")
const events = new EventTarget()
let prompt: Prompt | undefined
let status: Status = "help"
function update(next: Status) {
  status = next
  events.dispatchEvent(new Event("change"))
}

// Capture the single-use browser event even if the install panel isn't mounted yet.
window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault()
  prompt = event as Prompt
  update("ready")
})
window.addEventListener("appinstalled", () => {
  prompt = undefined
  update("installed")
})
function subscribe(refresh: () => void) {
  events.addEventListener("change", refresh)
  appWindow.addEventListener("change", refresh)
  return () => {
    events.removeEventListener("change", refresh)
    appWindow.removeEventListener("change", refresh)
  }
}

async function install() {
  const request = prompt
  if (!request || status === "prompting") return
  prompt = undefined
  update("prompting")
  try {
    await request.prompt()
    const { outcome } = await request.userChoice
    if (status !== "installed" && !prompt) update(outcome)
  } catch {
    if (status !== "installed" && !prompt) update("error")
  }
}

export function useInstallation() {
  const state = useSyncExternalStore(subscribe, () => status)
  const running = useSyncExternalStore(subscribe, () => appWindow.matches)
  const updates = useUpdates()
  const [offline, setOffline] = useState(false)
  useEffect(() => {
    navigator.serviceWorker?.ready.then(() => setOffline(true))
    const nav = navigator as Navigator & {
      getInstalledRelatedApps?: () => Promise<Array<{ platform: string }>>
    }
    if (!appWindow.matches) {
      nav
        .getInstalledRelatedApps?.()
        .then((apps) => {
          if (status === "help" && apps.some((app) => app.platform === "webapp")) update("installed")
        })
        .catch(() => {})
    }
  }, [])
  return { state, running, installed: running || state === "installed", offline, install, updates }
}

type Installation = ReturnType<typeof useInstallation>
const android = /Android/i.test(navigator.userAgent)
const mac = !android && /Mac/.test(navigator.platform)
const edge = /Edg\//.test(navigator.userAgent)
const safari = /Safari\//.test(navigator.userAgent) && !/Chrome\//.test(navigator.userAgent)
const platform = android
  ? "Android"
  : mac
    ? "Mac"
    : /Win/.test(navigator.platform)
      ? "Windows"
      : "ordinateur"

function instructions() {
  if (!window.isSecureContext) return "Ouvrez le site en HTTPS pour l’installer."
  if (window.self !== window.top) return "Ouvrez le site dans un onglet séparé pour l’installer."
  if (android)
    return "Dans Chrome, ouvrez ⋮ puis « Ajouter à l’écran d’accueil » et choisissez « Installer »."
  if (edge)
    return "Dans Edge, ouvrez le menu ⋯ puis « Applications » et choisissez « Installer ce site en tant qu’application »."
  if (mac && safari)
    return "Ouvrez cette page dans Chrome pour connecter vos écouteurs Bluetooth. L’ajout au Dock depuis Safari ne donne pas accès à Web Serial."
  return "Dans Chrome, cliquez sur l’icône d’installation dans la barre d’adresse. Vous pouvez aussi ouvrir ⋮ puis « Caster, enregistrer et partager » et « Installer la page en tant qu’application »."
}

export function Install({ app }: { app: Installation }) {
  const { state, installed, running, updates } = app
  const destination = android
    ? "l’écran d’accueil"
    : mac
      ? "le Dock"
      : platform === "Windows"
        ? "le menu Démarrer"
        : "le lanceur d’applications"
  return (
    <div className="space-y-5">
      <div className="flex items-center gap-4 rounded-3xl bg-page p-4">
        <img src="/icon-192.png" width={60} height={60} alt="" />
        <div>
          <p className="text-lg font-medium tracking-tight">Nothing X Web</p>
          <div className="flex items-center gap-2 text-sm text-soft">
            {installed ? <Check size={16} /> : android ? <Smartphone size={16} /> : <Laptop size={16} />}
            {running ? "Application ouverte" : installed ? "Application installée" : platform}
          </div>
        </div>
      </div>
      {updates.build && (
        <section className="space-y-3 rounded-3xl bg-tile p-4 text-sm">
          <div className="row gap-3">
            <span>Version web</span>
            <code className="text-xs text-soft">{updates.build.slice(0, 8)}</code>
          </div>
          {updates.supported && (
            <>
              <div role="status" className="text-soft leading-relaxed">
                {updates.status === "ready" && (
                  <p>
                    Mise à jour prête. Enregistrez vos modifications avant de recharger. Les connexions
                    Bluetooth seront interrompues.
                  </p>
                )}
                {updates.status === "current" && "L’application est à jour."}
                {updates.status === "error" && "Vérification impossible. Réessayez en ligne."}
              </div>
              {updates.status === "ready" ? (
                <button
                  className="pill w-full bg-ink text-page"
                  onClick={() => {
                    history.replaceState(null, "", "/#install")
                    location.reload()
                  }}
                >
                  Recharger l’application
                </button>
              ) : (
                <button
                  className="pill flex w-full items-center justify-center gap-2 bg-page"
                  onClick={() => void updates.check()}
                  disabled={updates.status === "checking"}
                >
                  <RefreshCw
                    size={16}
                    aria-hidden="true"
                    className={updates.status === "checking" ? "animate-spin" : ""}
                  />
                  {updates.status === "checking" ? "Vérification…" : "Vérifier les mises à jour"}
                </button>
              )}
            </>
          )}
        </section>
      )}
      <div role="status" className="space-y-3 text-sm leading-relaxed">
        {installed ? (
          <p>
            {running
              ? "Vous utilisez l’application dans sa propre fenêtre."
              : "Retrouvez Nothing X Web dans " + destination + "."}
          </p>
        ) : state === "prompting" || state === "accepted" ? (
          <p>
            {state === "prompting"
              ? "Confirmez l’installation dans le navigateur."
              : "Installation demandée. Le navigateur termine la configuration."}
          </p>
        ) : (
          <>
            {state === "dismissed" && <p>Installation annulée.</p>}
            {state === "error" && <p>La fenêtre d’installation n’a pas pu s’ouvrir.</p>}
            {state === "ready" ? (
              <button
                onClick={app.install}
                className="pill flex w-full items-center justify-center gap-2 bg-ink text-page"
              >
                <Download size={18} />
                Installer l’application
              </button>
            ) : (
              <p>{instructions()}</p>
            )}
            {mac && !safari && (
              <p className="text-soft">
                Pour la garder dans le Dock, faites un clic droit sur son icône puis sélectionnez «
                Options » et « Garder dans le Dock ».
              </p>
            )}
            {platform === "Windows" && (
              <p className="text-soft">
                Une fois ouverte, épinglez l’application à la barre des tâches par clic droit sur son
                icône.
              </p>
            )}
          </>
        )}
        {app.offline && (
          <p className="flex items-center gap-2 text-soft">
            <Check size={16} />
            Interface disponible hors connexion
          </p>
        )}
      </div>
    </div>
  )
}
