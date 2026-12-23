import { parseProfile, profileBytes } from "./eqProfile.ts"
import type { Model } from "./models.ts"
import type { Band } from "./bands.ts"

export type Profile = { name: string; bands: Band[]; precision?: Band[] }
type Library = { model: Model; raw?: string | null; profiles: Profile[] }

export function readLibrary(model: Model): Library {
  try {
    const raw = localStorage.getItem("eq:" + model)
    const saved: unknown = JSON.parse(raw ?? "[]")
    if (Array.isArray(saved)) {
      const profiles: Profile[] = []
      for (const data of saved.slice(0, 20)) {
        if (typeof data !== "string" || data.length > 1024) continue
        try {
          const { name, bands, precision } = parseProfile(
            Uint8Array.from(atob(data), (v) => v.charCodeAt(0)),
            model,
          )
          if (!profiles.some((p) => p.name === name)) profiles.push({ name, bands, precision })
        } catch {
          // Keep the remaining profiles available for preview and export.
        }
      }
      return { model, raw: profiles.length === saved.length ? raw : undefined, profiles }
    }
  } catch {
    // Refuse to overwrite entries we cannot read.
  }
  return { model, profiles: [] }
}

export async function saveLibrary(library: Library, profiles: Profile[]) {
  const { model } = library
  const key = "eq:" + model
  function save() {
    // A rename, delete or replacement may have been prepared in an older tab.
    if (library.raw === undefined || profiles.length > 20) throw Error()
    if (new Set(profiles.map((p) => p.name)).size !== profiles.length) throw Error()
    if (localStorage.getItem(key) !== library.raw) return
    const raw = JSON.stringify(
      profiles.map((p) =>
        btoa(String.fromCharCode(...profileBytes(p.name, p.bands, model, p.precision))),
      ),
    )
    localStorage.setItem(key, raw)
    return { model, raw, profiles }
  }
  return navigator.locks ? navigator.locks.request(key, save) : save()
}
