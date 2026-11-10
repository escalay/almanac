/**
 * Where "today" is asked for: the query (`lat`+`lon`, or `city` through the geocoder), else Cloudflare's location of
 * the caller (`request.cf`), else the `DEV_PLACE` variable for local runs. The client IP itself is never read here.
 */
import { ProblemError } from '../../kit/index.js'
import { geocode, type Outbound } from './upstream.js'
import { isZone } from './zone.js'

/** The fields of Cloudflare's `request.cf` this API reads. */
export type CfLocation = { city?: string; country?: string; latitude?: string; longitude?: string; timezone?: string }

export type Located = {
  city: string | null
  country: string | null
  lat: number
  lon: number
  source: 'ip' | 'query' | 'dev'
  /** Unknown yet for bare coordinates: the forecast names it. */
  tz?: string
}

export type PlaceQuery = { lat?: number; lon?: number; city?: string; tz?: string }

const hundredth = (value: number) => Math.round(value * 100) / 100

const LETTERS: Record<string, string> = { ß: 'ss', æ: 'ae', Æ: 'Ae', ø: 'o', Ø: 'O', đ: 'd', Đ: 'D', ł: 'l', Ł: 'L', ı: 'i', þ: 'th', Þ: 'Th', ð: 'd', œ: 'oe', Œ: 'Oe', '’': "'", 'ʻ': "'" }

/** A name a display with an ASCII font can draw: `Malmö` → `Malmo`. Null when nothing is left (a name in another script). */
export const asciiName = (name: string | undefined) => {
  const folded = (name ?? '').normalize('NFKD').replace(/\p{M}/gu, '').replace(/[^\x20-\x7e]/g, (letter) => LETTERS[letter] ?? '').replace(/\s+/g, ' ').trim()
  return folded || null
}
const invalid = (detail: string, message: string, ...paths: string[]) => new ProblemError('bad_request', { detail, errors: paths.map((path) => ({ in: 'query' as const, path, message })) })

/** `52.52,13.405,Europe/Berlin,Berlin,DE`: latitude, longitude, zone, then optionally city and country. */
export const parseDevPlace = (value: string): Located => {
  const [lat, lon, tz, city, country] = value.split(',').map((part) => part.trim())
  if (!lat || !lon || !tz || !Number.isFinite(Number(lat)) || !Number.isFinite(Number(lon)) || !isZone(tz)) throw new Error('DEV_PLACE must be "lat,lon,zone[,city[,country]]", e.g. "52.52,13.405,Europe/Berlin,Berlin,DE"')
  return { city: asciiName(city), country: asciiName(country), lat: hundredth(Number(lat)), lon: hundredth(Number(lon)), tz, source: 'dev' }
}

const fromCf = (cf: CfLocation | undefined): Located | null => {
  const lat = Number(cf?.latitude)
  const lon = Number(cf?.longitude)
  if (!cf?.latitude || !cf.longitude || !Number.isFinite(lat) || !Number.isFinite(lon) || !cf.timezone || !isZone(cf.timezone)) return null
  return { city: asciiName(cf.city), country: asciiName(cf.country), lat: hundredth(lat), lon: hundredth(lon), tz: cf.timezone, source: 'ip' }
}

export const locate = async ({ query, cf, devPlace, outbound }: { query: PlaceQuery; cf: CfLocation | undefined; devPlace: string | undefined; outbound: Outbound }): Promise<Located> => {
  if (query.tz !== undefined && !isZone(query.tz)) throw invalid(`"${query.tz}" is not an IANA time zone. Pass one like Europe/Berlin, or leave tz out.`, 'not an IANA time zone', 'tz')
  if ((query.lat === undefined) !== (query.lon === undefined)) throw invalid('lat and lon go together: pass both, or neither.', 'missing', query.lat === undefined ? 'lat' : 'lon')
  if (query.city !== undefined && query.lat !== undefined) throw invalid('Pass either city or lat and lon, not both.', 'not allowed with lat and lon', 'city')

  if (query.lat !== undefined && query.lon !== undefined) return { city: null, country: null, lat: hundredth(query.lat), lon: hundredth(query.lon), tz: query.tz, source: 'query' }
  if (query.city !== undefined) {
    const found = await geocode(outbound, query.city)
    if (!found || !isZone(found.timezone)) throw new ProblemError('not_found', { detail: `No place named "${query.city}". Try another spelling or the nearest larger city, or pass lat and lon.` })
    return { city: asciiName(found.name), country: asciiName(found.country_code), lat: hundredth(found.latitude), lon: hundredth(found.longitude), tz: query.tz ?? found.timezone, source: 'query' }
  }
  const located = fromCf(cf) ?? (devPlace ? parseDevPlace(devPlace) : null)
  if (!located) throw invalid('This request carries no location (it did not come through Cloudflare, or the address has none). Pass lat and lon, with tz when you know it, or city.', 'needed: the request carries no location', 'lat', 'lon')
  return { ...located, tz: query.tz ?? located.tz }
}
