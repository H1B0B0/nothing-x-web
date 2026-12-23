import type { WatchModel } from "../watchModels.ts"

export type City = {
  name: string
  country: string
  region: string
  latitude: number
  longitude: number
  timezone: string
}
type Series = { time: number[]; weather_code: number[] }
export type Forecast = {
  current: { time: number; temperature_2m: number; relative_humidity_2m: number; weather_code: number }
  daily: Series & {
    temperature_2m_max: number[]
    temperature_2m_min: number[]
    sunrise: number[]
    sunset: number[]
  }
  hourly: Series & { temperature_2m: number[] }
}
async function request(url: URL, signal: AbortSignal) {
  const res = await fetch(url, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]),
    cache: "no-store",
    credentials: "omit",
    referrerPolicy: "no-referrer",
    redirect: "error",
  })
  if (!res.ok) throw Error()
  return res.json()
}
export async function searchCity(value: string, signal: AbortSignal) {
  if (!/^[\p{L}\p{M} .’'-]{2,64}$/u.test(value.trim())) throw Error()
  const url = new URL("https://geocoding-api.open-meteo.com/v1/search")
  url.search = new URLSearchParams({ name: value.trim(), language: "fr", count: "5" }).toString()
  const data = await request(url, signal)
  const list: City[] = data.results ?? []
  return list
    .slice(0, 5)
    .filter(
      (c) =>
        typeof c.name === "string" &&
        c.name.length <= 100 &&
        typeof c.country === "string" &&
        typeof c.timezone === "string" &&
        Number.isFinite(c.latitude) &&
        Math.abs(c.latitude) <= 90 &&
        Number.isFinite(c.longitude) &&
        Math.abs(c.longitude) <= 180,
    )
    .map((c) => ({ ...c, region: String((c as City & { admin1?: string }).admin1 ?? "") }))
}
export async function forecast(city: City, signal: AbortSignal): Promise<Forecast> {
  const url = new URL("https://api.open-meteo.com/v1/forecast")
  url.search = new URLSearchParams({
    latitude: city.latitude.toFixed(2),
    longitude: city.longitude.toFixed(2),
    timezone: city.timezone,
    current: "temperature_2m,weather_code,relative_humidity_2m",
    daily: "weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset",
    hourly: "weather_code,temperature_2m",
    timeformat: "unixtime",
  }).toString()
  const result = await request(url, signal)
  if (
    result.current_units?.temperature_2m !== "°C" ||
    result.hourly_units?.temperature_2m !== "°C" ||
    result.daily_units?.temperature_2m_max !== "°C"
  )
    throw Error()
  return result
}
const invalid = "Prévisions périmées, incomplètes ou format inconnu."
function check(value: number, min: number, max: number) {
  if (!Number.isFinite(value) || value < min || value > max) throw Error(invalid)
  return Math.round(value)
}
function condition(code: number, night = false) {
  if (code === 0) return night ? 23 : 1
  if (code === 1 || code === 2) return night ? 24 : 26
  if (code === 3) return 3
  if (code === 45 || code === 48) return 6
  if ([51, 53, 55, 61, 63, 65, 80, 81, 82].includes(code)) return 4
  if ([56, 57, 66, 67].includes(code)) return 14
  if ([71, 73, 75, 77, 85, 86].includes(code)) return 11
  if ([95, 96, 99].includes(code)) return 9
  throw Error(invalid)
}
const temp = (n: number) => check(n, -90, 70) + 100
export function weather(
  model: WatchModel["id"],
  city: string,
  { current, daily, hourly }: Forecast,
  now: number,
) {
  if (!city.trim() || /[\p{Cc}\p{Cf}]/u.test(city)) throw Error(invalid)
  const legacy = model === "D395"
  const out = new Uint8Array(legacy ? 141 : 199)
  const v = new DataView(out.buffer)
  const seconds = Math.floor(now / 1000)
  check(current.time, seconds - 3600, seconds + 300)
  check(daily.time[0], seconds - 90000, seconds)
  if (!(seconds < daily.time[1])) throw Error(invalid)
  function night(t: number, i: number) {
    return t < daily.sunrise[i] || t >= daily.sunset[i]
  }
  for (let i = 0; i < 7; i++) {
    const day = check(daily.time[i], daily.time[0] + i * 86400 - 3600, daily.time[0] + i * 86400 + 3600)
    const rise = check(daily.sunrise[i], day, day + 90000)
    const set = check(daily.sunset[i], rise + 1, day + 90000)
    const max = temp(daily.temperature_2m_max[i]),
      min = temp(daily.temperature_2m_min[i])
    if (max < min) throw Error(invalid)
    out.set(
      [
        i ? condition(daily.weather_code[i]) : condition(current.weather_code, night(seconds, 0)),
        i ? max : temp(current.temperature_2m),
        max,
        min,
        i ? 0 : check(current.relative_humidity_2m, 0, 100),
      ],
      9 * i,
    )
    if (!legacy) {
      v.setUint32(143 + i * 8, rise, true)
      v.setUint32(147 + i * 8, set, true)
    }
  }
  const first = hourly.time.findIndex((t) => t > seconds)
  if (first < 0 || hourly.time[first] > seconds + 3600) throw Error(invalid)
  for (let i = 0; i < 24; i++) {
    const j = first + i,
      t = hourly.time[j]
    if (t !== hourly.time[first] + i * 3600) throw Error(invalid)
    const index = t >= daily.time[2] ? 2 : t >= daily.time[1] ? 1 : 0
    out.set(
      [temp(hourly.temperature_2m[j]), condition(hourly.weather_code[j], night(t, index))],
      63 + 2 * i,
    )
  }
  new TextEncoder().encodeInto(city, out.subarray(111, legacy ? 141 : 143))
  return out
}
