import { createRoot } from "react-dom/client"

import "./style.css"
import { App } from "./App"
// Discard obsolete pairing data from the retired local menu.
localStorage.removeItem("nxw.macMenu")
createRoot(document.getElementById("root")!).render(<App />)
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => console.warn("Mode hors ligne indisponible"))
  })
}
