import { useEffect, useState } from "react"
import { BluetoothConnected, RefreshCw } from "lucide-react"
import type { Multipoint, SourceList } from "../device/multipoint"

export function Sources({ manager }: { manager: Multipoint }) {
  const [open, setOpen] = useState(false)
  const [list, setList] = useState<SourceList>({ busy: true, message: "", sources: [] })
  useEffect(() => {
    if (open) return manager.open(setList)
    setList({ busy: true, message: "", sources: [] })
  }, [manager, open])
  return (
    <details
      onToggle={(e) => setOpen(e.currentTarget.open)}
      className="rounded-3xl bg-tile px-5 py-4 text-sm"
    >
      <summary className="cursor-pointer font-medium">Sources Bluetooth</summary>
      {open && (
        <>
          <div className="row mt-3">
            <p role="status" className="text-soft">
              {list.busy
                ? "Lecture des connexions…"
                : list.message ||
                  (list.sources.length
                    ? list.sources.filter((s) => s.connected).length + " / 2 connectées"
                    : "Aucune source mémorisée")}
            </p>
            <button
              className="round shrink-0 bg-panel"
              aria-label="Actualiser les sources"
              disabled={list.busy}
              onClick={() => manager.refresh()}
            >
              <RefreshCw className={list.busy ? "animate-spin" : ""} size={16} />
            </button>
          </div>
          <ul className="divide-y divide-soft/15">
            {list.sources.map((s, i) => (
              <li className="row py-3" key={i}>
                <div className="min-w-0">
                  <bdi className="block break-all font-medium">{s.name}</bdi>
                  <span className="mt-1 flex items-center gap-1 text-xs text-soft">
                    {s.connected && <BluetoothConnected size={13} />}
                    {s.owner ? "Source principale · " : ""}
                    {s.connected ? "Connectée" : "Mémorisée"}
                  </span>
                </div>
                {s.canChange && (
                  <button
                    className="shrink-0 rounded-full bg-panel px-3 py-2 text-xs"
                    onClick={() => {
                      if (
                        window.confirm(
                          (s.connected ? "Déconnecter" : "Connecter") +
                            " « " +
                            s.name +
                            " » ? Le son peut être interrompu.",
                        )
                      )
                        manager.change(i, s)
                    }}
                  >
                    {s.connected ? "Déconnecter" : "Connecter"}
                  </button>
                )}
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs leading-relaxed text-soft">
            Sources mémorisées par votre appareil audio. La source principale et les connexions non
            identifiées sont protégées.
          </p>
        </>
      )}
    </details>
  )
}
