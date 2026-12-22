import { useState } from "react"
import { Mic, ChevronRight, AudioLines, ArrowRight, Keyboard, CircleHelp } from "lucide-react"
import type { Talk } from "./useTalk"
import type { Device } from "../device/useDevice"
import { Options, Switch } from "../ui/Controls"
import { MicOptions } from "../ui/Settings"
import { signal, keys, shortcut, type Target } from "./bridge"

export function TalkButton({ talk: t }: { talk: Talk }) {
  return (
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
  )
}

export function TalkCard({ talk: t, open }: { talk: Talk; open: () => void }) {
  return (
    <section className={"card row gap-4 max-sm:px-5 " + (t.active ? "bg-accent text-white" : "")}>
      <TalkButton talk={t} />
      <button onClick={open} aria-label="Configurer le push-to-talk" className="row flex-1 text-left">
        <span>
          <b className="title">Push-to-talk</b>
          <span aria-live="polite" className={"mt-1 block text-sm " + (!t.active ? "text-soft" : "")}>
            {t.active ? (
              t.active + " actif · " + (t.bridge?.target ?? "Test visuel")
            ) : (
              <>
                {t.armed ? "Boîtier associé" : "Bouton TALK"} ·{" "}
                {t.bridge ? t.target + " " + shortcut(t.target, t.key) : "Test visuel"}
              </>
            )}
          </span>
        </span>
        <ChevronRight size={20} />
      </button>
    </section>
  )
}

function Pairing({ talk: t }: { talk: Talk }) {
  const [token, set] = useState("")
  const [error, warn] = useState(false)
  const [copied, confirm] = useState(false)
  const local = location.protocol === "http:" && ["localhost", "127.0.0.1"].includes(location.hostname)
  const command =
    (/Win/.test(navigator.platform) ? "py -3" : "python3") +
    " companion/bridge.py --origin " +
    location.origin
  async function connect() {
    const bridge = { target: t.target, key: t.key, token: token.trim() }
    try {
      await signal(bridge, "check")
      t.setBridge(bridge)
      set("")
      warn(false)
    } catch {
      warn(true)
    }
  }
  if (t.bridge)
    return (
      <button
        className="pill w-full"
        onClick={() => {
          t.release()
          t.setBridge(null)
        }}
      >
        Dissocier {t.bridge.target}
      </button>
    )
  return (
    <details className="group rounded-2xl bg-tile px-4 text-sm">
      <summary className="row cursor-pointer list-none py-4 font-medium">
        <CircleHelp size={18} />
        <span className="flex-1">Comment envoyer la touche à {t.target} ?</span>
        <ChevronRight size={16} className="group-open:rotate-90" />
      </summary>
      <div className="space-y-3 pb-4">
        <p>
          Le navigateur ne peut pas appuyer sur une touche dans une autre application. Le relais local le
          fait tant que vous maintenez TALK. Il ne capte aucun son.
        </p>
        {local ? (
          <>
            <p>
              Dans le dossier du projet, lancez cette commande puis saisissez le code affiché par le
              relais.
            </p>
            <code className="block break-all rounded-xl bg-page p-3 text-xs">{command}</code>
            <button
              className="text-sm underline"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(command)
                  confirm(true)
                } catch {
                  confirm(false)
                }
              }}
            >
              {copied ? "Commande copiée" : "Copier la commande"}
            </button>
            <form
              className="row"
              onSubmit={(e) => {
                e.preventDefault()
                void connect()
              }}
            >
              <input
                className="min-w-0 flex-1 rounded-xl bg-panel p-3"
                aria-label="Code du relais"
                type="password"
                autoComplete="off"
                placeholder="Code du relais"
                value={token}
                required
                onChange={(e) => set(e.target.value)}
              />
              <button className="pill bg-ink text-page">Associer</button>
            </form>
            {error && (
              <p role="alert">Vérifiez que le relais est lancé avec la bonne adresse et le bon code.</p>
            )}
          </>
        ) : (
          <p>Pour associer le relais, lancez la PWA en local sur votre ordinateur.</p>
        )}
        <a
          className="block underline"
          href="https://github.com/H1B0B0/nothing-x-web/tree/main/companion"
          target="_blank"
          rel="noreferrer"
        >
          Guide Windows et macOS
        </a>
      </div>
    </details>
  )
}

function Diagnostic({ text }: { text: string }) {
  const [copied, setCopied] = useState(false)
  const [manual, setManual] = useState(false)
  return (
    <div className="space-y-2 text-sm">
      <button
        className="pill w-full"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(text)
            setCopied(true)
          } catch {
            setManual(true)
          }
        }}
      >
        {copied ? "Diagnostic copié" : "Copier le diagnostic"}
      </button>
      <details open={manual}>
        <summary className="cursor-pointer text-soft">Voir le rapport local</summary>
        <pre className="mt-2 max-h-40 select-all overflow-auto rounded-xl bg-tile p-3 text-xs whitespace-pre-wrap">
          {text}
        </pre>
        <p className="mt-2 text-soft">
          Aucun enregistrement audio. Seuls les codes, tailles et délais des messages et les réglages du
          micro sont résumés.
        </p>
      </details>
    </div>
  )
}

export function TalkPanel({ device: d, talk: t }: { device: Device; talk: Talk }) {
  const binding = shortcut(t.target, t.key)
  return (
    <>
      <div className="space-y-3 rounded-3xl bg-page p-5">
        <div className="row" aria-live="polite">
          <div className="flex items-center gap-2">
            <span
              className={"size-2 rounded-full " + (t.active ? "animate-pulse bg-accent" : "bg-soft")}
            />
            <b className="font-medium">{t.active ? "Appui détecté" : "Bouton TALK"}</b>
          </div>
          <ArrowRight size={17} className="text-soft" />
          <kbd
            className={
              "rounded-xl px-3 py-2 font-sans text-sm font-medium " +
              (t.active ? "bg-accent text-white" : "bg-tile")
            }
          >
            {binding}
          </kbd>
        </div>
        {d.status !== "live" ? (
          <>
            <p className="text-sm text-soft">
              En démo, le bouton du boîtier ne peut pas être détecté. Pour le tester, connectez les Ear
              (3) dans Chrome sur Android ou sur ordinateur.
            </p>
            <button
              className="pill w-full bg-ink text-page"
              disabled={!navigator.serial}
              onClick={d.connect}
            >
              Connecter les Ear (3)
            </button>
          </>
        ) : (
          <>
            <p className="text-sm text-soft">
              {t.pair
                ? "Deux cycles identiques reçus. Vérifiez le voyant avant d’associer une application."
                : "Pendant un appel de test avec les Ear (3) comme micro, lancez la détection. Maintenez TALK une seconde, relâchez puis recommencez une fois en moins de 12 secondes."}
            </p>
            {t.learning && (
              <div className="space-y-2 text-sm tabular-nums">
                <div className="row">
                  <span className="flex items-center gap-2">
                    <span className="size-2 animate-pulse rounded-full bg-accent" />
                    Écoute en cours
                  </span>
                  <span>{t.progress.seconds} s</span>
                </div>
                <div className="row text-soft">
                  <span>Messages reçus</span>
                  {t.progress.frames}
                </div>
                <div className="row text-soft">
                  <span>Notifications</span>
                  {t.progress.notifications}
                </div>
                <div className="row text-soft">
                  <span>Signaux possibles</span>
                  {t.samples.length}/4
                </div>
              </div>
            )}
            <button
              className="pill w-full bg-ink text-page"
              onClick={t.learning ? t.reset : t.calibrate}
            >
              {t.learning ? "Annuler la détection" : t.pair ? "Recommencer" : "Détecter les appuis"}
            </button>
            {t.message && (
              <p role="status" className="text-sm">
                {t.message}
              </p>
            )}
            {t.diagnostic && <Diagnostic text={t.diagnostic} />}
            {t.pair && (
              <Switch
                label="Utiliser ce signal pour TALK"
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
      <MicOptions device={d} />
      <div className="space-y-3 border-t border-soft/20 pt-5">
        <h3 className="flex items-center gap-2 font-medium">
          <Keyboard size={20} />
          Raccourci envoyé
        </h3>
        {!t.bridge && (
          <Options
            options={["Discord", "Teams"]}
            current={t.target}
            select={(s) => t.setTarget(s as Target)}
          />
        )}
        {t.target === "Discord" ? (
          <>
            {!t.bridge && (
              <div className="grid grid-cols-5 gap-2">
                {keys.map((k) => (
                  <button
                    key={k}
                    className="rounded-xl bg-tile py-3 text-sm font-medium aria-pressed:bg-ink aria-pressed:text-page"
                    aria-pressed={t.key === k}
                    onClick={() => t.setKey(k)}
                  >
                    {k}
                  </button>
                ))}
              </div>
            )}
            <p className="text-sm text-soft">
              Dans Discord, choisissez « Appuyer-pour-parler » et affectez la touche {t.key}. Elle sera
              maintenue tant que vous appuyez sur TALK.
            </p>
          </>
        ) : (
          <p className="text-sm text-soft">
            Teams utilise {binding} pour réactiver temporairement le micro. Activez le raccourci dans
            Teams et gardez la réunion au premier plan.
          </p>
        )}
        {!t.bridge && (
          <p className="text-sm text-soft">Test visuel uniquement tant que le relais est déconnecté.</p>
        )}
        <Pairing talk={t} />
      </div>
    </>
  )
}
