import type { Device } from "../device/useDevice"

export function FitTest({ device }: { device: Device }) {
  const fit = device.state.fit
  const running = fit === "running"
  return (
    <div className="space-y-2 border-t border-soft/20 pt-4">
      <h3>Test d’ajustement des embouts</h3>
      <p className="text-sm text-soft">
        Mettez les deux écouteurs et arrêtez la musique. Le test émet un son pendant quelques secondes.
      </p>
      <button
        className="pill w-full"
        disabled={running}
        onClick={() => device.active?.session.testFit()}
      >
        {running ? "Mesure en cours…" : "Lancer le test"}
      </button>
      <p role="status" className="text-sm">
        {fit === "timeout"
          ? "Aucun résultat reçu."
          : Array.isArray(fit)
            ? fit.includes(2)
              ? "Vérifiez que les deux écouteurs sont en place."
              : fit
                  .map(
                    (value, i) =>
                      (i ? "Droite" : "Gauche") + (value ? " à ajuster" : " · bon ajustement"),
                  )
                  .join(" · ")
            : null}
      </p>
    </div>
  )
}
