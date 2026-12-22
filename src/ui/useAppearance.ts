import { useEffect, useState } from "react"

export function useAppearance() {
  const [theme, setTheme] = useState(localStorage.getItem("theme") || "Sombre")
  const [light, setLight] = useState(false)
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
  return { light, theme, setTheme }
}
