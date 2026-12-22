import { useState } from "react"
import { Monitor, ExternalLink } from "lucide-react"
import type { MacMenu } from "./useMacMenu"
import { validCode } from "./protocol"

const messages = {
  off: "Non associée",
  connecting: "Connexion au menu…",
  offline: "Ouvre Nothing X Menu et autorise le réseau local dans Chrome.",
  invalid: "Code incorrect. Copie à nouveau le code dans le menu Mac.",
  ready: "Menu connecté",
}

export function MenuSettings({ menu }: { menu: MacMenu }) {
  const [code, set] = useState("")
  return (
    <details className="rounded-3xl bg-tile p-5 text-sm" open={menu.status === "invalid" || undefined}>
      <summary className="cursor-pointer font-medium">
        <Monitor className="mx-1 inline" size={17} /> Barre des menus Mac
        <span className="ml-2 text-xs text-soft" role="status">
          {messages[menu.status]}
        </span>
      </summary>
      <div className="mt-4 space-y-3 leading-relaxed">
        {menu.status === "off" && (
          <>
            <p>
              Pour afficher les batteries et changer le mode d’écoute depuis la barre du Mac, installe le
              compagnon local. Garde cette fenêtre ouverte, même réduite.
            </p>
            <a
              className="inline-flex items-center gap-2 underline"
              href="https://github.com/H1B0B0/nothing-x-web/tree/main/mac#installation"
              target="_blank"
              rel="noreferrer"
            >
              Installer Nothing X Menu <ExternalLink size={14} />
            </a>
            <p>Dans le menu du Mac, clique sur « Copier le code d’association », puis colle-le ici.</p>
            <form
              className="flex gap-2"
              onSubmit={(event) => {
                event.preventDefault()
                if (validCode(code)) {
                  menu.pair(code)
                  set("")
                }
              }}
            >
              <input
                type="password"
                autoComplete="off"
                maxLength={32}
                placeholder="Code d’association"
                aria-label="Code d’association"
                className="min-w-0 flex-1 rounded-full bg-page px-4"
                value={code}
                onChange={(e) => set(e.target.value.trim().toLowerCase())}
              />
              <button type="submit" className="pill bg-ink text-page" disabled={!validCode(code)}>
                Associer
              </button>
            </form>
          </>
        )}
        {menu.status === "ready" && (
          <p>
            Seul l’appareil audio affiché répond au menu. Sur Ear (3), active le suivi audio depuis le
            Mac en appel. Le silence ne confirme pas que TALK est relâché.
          </p>
        )}
        {menu.status !== "off" && (
          <button className="pill bg-page" onClick={menu.forget}>
            Dissocier ce navigateur
          </button>
        )}
      </div>
    </details>
  )
}
