import { useState } from "react"
import { Mic, ChevronRight, AudioLines } from "lucide-react"
import type { Talk } from "./useTalk"
import type { Device } from "../device/useDevice"
import { Options, Switch } from "../ui/Controls"
import { MicOptions } from "../ui/Settings"
import { signal, type Target } from "./bridge"

export function TalkCard({ talk: t, open }: { talk: Talk; open: () => void }) {
  return (
    <section className={"card row gap-4 max-sm:px-5 " + (t.active ? "bg-accent text-white" : "")}>
      <button
        aria-pressed={!!t.active}
        aria-label="Maintenir pour parler"
        className={
          "grid size-16 shrink-0 touch-none select-none place-items-center rounded-full " +
          (t.active ? "bg-white text-accent" : "bg-accent text-white hover:brightness-110")
        }
        onContextMenu={(e) => e.preventDefault()}
        onPointerDown={(e) => {
          if (e.button === 0) {
            e.currentTarget.setPointerCapture(e.pointerId)
            t.hold("Bouton")
          }
        }}
        onLostPointerCapture={() => t.release("Bouton")}
        onPointerUp={() => t.release("Bouton")}
        onPointerCancel={() => t.release("Bouton")}
        onKeyDown={(e) => {
          if (["Space", "Enter"].includes(e.code) && !e.repeat) t.hold("Bouton")
        }}
        onKeyUp={() => t.release("Bouton")}
        onBlur={() => t.release("Bouton")}
      >
        {t.active ? <AudioLines className="animate-pulse" size={30} /> : <Mic size={27} />}
      </button>
      <button onClick={open} aria-label="Configurer le push-to-talk" className="row flex-1 text-left">
        <span>
          <b className="title">Push-to-talk</b>
          <span aria-live="polite" className={"mt-1 block text-sm " + (!t.active ? "text-soft" : "")}>
            {t.active ? (
              t.active + " actif · " + (t.bridge?.target ?? "Test visuel")
            ) : (
              <>
                Maintenir{" "}
                <kbd className="rounded-md border border-soft/40 px-1.5 py-0.5 font-sans text-xs">
                  {t.key === "Space" ? "Espace" : t.key}
                </kbd>
                {t.bridge ? " · " + t.bridge.target : t.armed ? " · TALK" : " · Test visuel"}
              </>
            )}
          </span>
        </span>
        <ChevronRight size={20} />
      </button>
    </section>
  )
}

function Relay({ talk: t }: { talk: Talk }) {
  const [target, select] = useState<Target>(t.bridge?.target ?? "Discord")
  const [token, set] = useState("")
  const [error, warn] = useState(false)
  async function connect() {
    const bridge = { target, token: token.trim() }
    try {
      await signal(bridge, "check")
      t.setBridge(bridge)
      set("")
      warn(false)
    } catch {
      warn(true)
    }
  }
  return (
    <div className="space-y-3 border-t border-soft/20 pt-5">
      <h3 className="font-medium">Relais clavier facultatif</h3>
      {t.bridge ? (
        <button className="pill" onClick={() => t.setBridge(null)}>
          Déconnecter {t.bridge.target}
        </button>
      ) : (
        <>
          <p className="text-sm text-soft">
            Lancez le{" "}
            <a
              className="underline"
              href="https://github.com/H1B0B0/nothing-x-web/tree/main/companion"
              target="_blank"
              rel="noreferrer"
            >
              relais local
            </a>{" "}
            sur votre ordinateur avec l’origine <code className="break-all">{location.origin}</code>.
          </p>
          <Options options={["Discord", "Teams"]} current={target} select={(s) => select(s as Target)} />
          <p className="text-sm text-soft">
            {target === "Discord"
              ? "Associez F13 à Appuyer-pour-parler dans Discord sur ordinateur."
              : "Activez le raccourci temporaire dans Teams et gardez la réunion au premier plan. Ctrl + Espace sur Windows, Option + Espace sur Mac."}
          </p>
          <form
            className="row"
            onSubmit={(e) => {
              e.preventDefault()
              void connect()
            }}
          >
            <input
              className="min-w-0 flex-1 rounded-xl bg-tile p-3"
              aria-label="Code du relais"
              type="password"
              autoComplete="off"
              placeholder="Code du relais"
              value={token}
              required
              onChange={(e) => set(e.target.value)}
            />
            <button className="pill">Associer</button>
          </form>
          {error && (
            <p role="alert" className="text-sm">
              Vérifiez le code, l’origine autorisée et le relais local.
            </p>
          )}
        </>
      )}
    </div>
  )
}

export function TalkPanel({ device: d, talk: t }: { device: Device; talk: Talk }) {
  return (
    <>
      <p className="text-sm text-soft">
        Maintenez le bouton rouge ou la touche choisie sur l’écran principal. Sans relais, seul
        l’indicateur visuel change. Aucun son n’est enregistré.
      </p>
      <label className="row">
        Touche locale
        <select
          className="rounded-xl bg-tile p-3"
          value={t.key}
          onChange={(e) => t.setKey(e.target.value)}
        >
          {["Space", "F8", "F9", "F10", "F14", "F15", "F16"].map((k) => (
            <option key={k} value={k}>
              {k === "Space" ? "Espace" : k}
            </option>
          ))}
        </select>
      </label>
      {d.profile.talk && (
        <>
          <MicOptions device={d} />
          <div className="space-y-3 border-t border-soft/20 pt-5">
            <h3>Bouton TALK · expérimental</h3>
            {d.status !== "live" ? (
              <p className="text-sm text-soft">
                Connectez les Ear (3) pour vérifier si votre boîtier signale les appuis.
              </p>
            ) : (
              <>
                <p className="text-sm text-soft">
                  Pendant la détection, appuyez et relâchez TALK deux fois. Certains boîtiers changent
                  uniquement de micro.
                </p>
                {t.learning ? (
                  <button className="pill" onClick={t.reset}>
                    Écoute en cours ({t.samples.length}/4) · Annuler
                  </button>
                ) : (
                  <button className="pill" onClick={t.calibrate}>
                    Détecter les appuis
                  </button>
                )}
                {t.samples.length > 0 && (
                  <div className="font-mono text-xs text-soft">{t.samples.join(" · ")}</div>
                )}
                {t.message && (
                  <p role="status" className="text-sm">
                    {t.message}
                  </p>
                )}
                {t.pair && (
                  <Switch
                    label={t.active === "Boîtier" ? "Appui détecté" : "Utiliser ce signal pour TALK"}
                    value={t.armed}
                    toggle={(v) => {
                      t.release()
                      t.arm(v)
                    }}
                  />
                )}
              </>
            )}
          </div>
        </>
      )}
      <Relay talk={t} />
    </>
  )
}
