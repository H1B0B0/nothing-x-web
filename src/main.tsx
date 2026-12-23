import { createRoot } from "react-dom/client"

import "./style.css"
import { App } from "./App"
// Discard obsolete pairing data from the retired local menu.
localStorage.removeItem("nxw.macMenu")
createRoot(document.getElementById("root")!).render(<App />)
