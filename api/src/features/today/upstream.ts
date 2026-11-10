/**
 * Open-Meteo, the only upstream: the forecast (which also names the zone of a coordinate) and the geocoder. Every call
 * goes through the injected `fetch` with a timeout, and answers are kept in the injected cache under keys that hold
 * only a rounded coordinate or a city name, never anything about the caller.
 */
import { z } from '@hono/zod-openapi'
import { ProblemError } from '../../kit/index.js'

export type CacheLike = { match: (key: string) => Promise<Response | undefined>; put: (key: string, response: Response) => Promise<void> }
export type Outbound = { fetch: (url: string, init?: { signal?: AbortSignal }) => Promise<Response>; cache: CacheLike; timeoutMs: number }

export const WEATHER_TTL_SECONDS = 15 * 60
const PLACE_TTL_SECONDS = 30 * 86_400
const KEY_ORIGIN = 'https://almanac.internal'

/** A cache in this process's memory, for tests and runtimes without the Workers Cache API. */
export const memoryCache = (now: () => number = () => Date.now() / 1000): CacheLike => {
  const entries = new Map<string, { body: string; expires: number }>()
  return {
    match: async (key) => {
      const entry = entries.get(key)
      return entry && entry.expires > now() ? new Response(entry.body) : undefined
    },
    put: async (key, response) => {
      const maxAge = Number(response.headers.get('cache-control')?.match(/max-age=(\d+)/)?.[1] ?? 0)
      entries.set(key, { body: await response.text(), expires: now() + maxAge })
    },
  }
}

const fetchJson = async ({ fetch, timeoutMs }: Outbound, url: string): Promise<unknown> => {
  const abort = new AbortController()
  let timer: ReturnType<typeof setTimeout> | undefined
  // Raced as well as aborted: a fetch that ignores the signal still can't hold the answer back
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      abort.abort()
      reject(new Error(`no answer in ${timeoutMs} ms`))
    }, timeoutMs)
  })
  try {
    const response = await Promise.race([fetch(url, { signal: abort.signal }), timeout])
    if (!response.ok) throw new Error(`answered ${response.status}`)
    return await Promise.race([response.json(), timeout])
  } finally {
    clearTimeout(timer)
  }
}

const cached = async <Value>(cache: CacheLike, key: string, parse: (json: unknown) => Value | undefined): Promise<Value | undefined> => {
  try {
    const hit = await cache.match(`${KEY_ORIGIN}/${key}`)
    return hit ? parse(await hit.json()) : undefined
  } catch {
    return undefined
  }
}

const keep = (cache: CacheLike, key: string, value: unknown, ttlSeconds: number) =>
  cache.put(`${KEY_ORIGIN}/${key}`, new Response(JSON.stringify(value), { headers: { 'content-type': 'application/json', 'cache-control': `public, max-age=${ttlSeconds}` } })).catch(() => undefined)

const ForecastSchema = z.object({
  timezone: z.string(),
  current: z.object({ time: z.number(), temperature_2m: z.number(), weather_code: z.number(), wind_speed_10m: z.number(), is_day: z.number() }),
  hourly: z.object({ time: z.array(z.number()), temperature_2m: z.array(z.number().nullable()), weather_code: z.array(z.number().nullable()) }),
})
export type Forecast = z.infer<typeof ForecastSchema>

const coordinateKey = (lat: number, lon: number) => `${lat.toFixed(2)},${lon.toFixed(2)}`

export const forecastUrl = (lat: number, lon: number) =>
  `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(2)}&longitude=${lon.toFixed(2)}&current=temperature_2m,weather_code,wind_speed_10m,is_day&hourly=temperature_2m,weather_code&forecast_hours=16&timeformat=unixtime&timezone=auto`

/** The forecast for a coordinate rounded to 2 decimals, kept 15 minutes; null when Open-Meteo fails or answers nonsense. */
export const forecastFor = async (outbound: Outbound, lat: number, lon: number): Promise<Forecast | null> => {
  const key = coordinateKey(lat, lon)
  const parse = (json: unknown) => ForecastSchema.safeParse(json).data
  const hit = await cached(outbound.cache, `forecast/${key}`, parse)
  if (hit) return hit
  const forecast = await fetchJson(outbound, forecastUrl(lat, lon)).then(parse, () => undefined)
  if (!forecast) return null
  await Promise.all([keep(outbound.cache, `forecast/${key}`, forecast, WEATHER_TTL_SECONDS), keep(outbound.cache, `zone/${key}`, { tz: forecast.timezone }, PLACE_TTL_SECONDS)])
  return forecast
}

/** The zone an earlier forecast named for this coordinate (kept 30 days), for when Open-Meteo is down. */
export const rememberedZone = (outbound: Outbound, lat: number, lon: number) =>
  cached(outbound.cache, `zone/${coordinateKey(lat, lon)}`, (json) => z.object({ tz: z.string() }).safeParse(json).data?.tz)

const GeocodedSchema = z.object({ name: z.string(), country_code: z.string().optional(), latitude: z.number(), longitude: z.number(), timezone: z.string() })
const GeocodingSchema = z.object({ results: z.array(GeocodedSchema).optional() })
export type Geocoded = z.infer<typeof GeocodedSchema>

export const geocodingUrl = (city: string) => `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=en&format=json`

/** The best match for a city name, kept 30 days; null when nothing matches. Throws `upstream` when the geocoder fails. */
export const geocode = async (outbound: Outbound, city: string): Promise<Geocoded | null> => {
  const key = `city/${encodeURIComponent(city.toLowerCase())}`
  const hit = await cached(outbound.cache, key, (json) => GeocodedSchema.safeParse(json).data)
  if (hit) return hit
  const found = await fetchJson(outbound, geocodingUrl(city)).then(
    (json) => GeocodingSchema.parse(json).results?.[0] ?? null,
    () => {
      throw new ProblemError('upstream', { detail: 'The geocoder (Open-Meteo) did not answer, so the city could not be located. Retry later, or pass lat, lon and tz, which need no upstream.' })
    },
  )
  if (found) await keep(outbound.cache, key, found, PLACE_TTL_SECONDS)
  return found
}
