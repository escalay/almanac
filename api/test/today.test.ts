import { describe, expect, it } from 'vitest'
import { createApp, RATE_LIMIT, type AppOptions } from '../src/app.js'
import { asciiName } from '../src/features/today/place.js'
import { memoryCache } from '../src/features/today/upstream.js'
import type { Today } from '../src/features/today/routes.js'
import { BERLIN_FORECAST, fakeUpstream, NOW } from './fixtures/open-meteo.js'

const BERLIN_CF = { city: 'Berlin', country: 'DE', latitude: '52.52000', longitude: '13.40500', timezone: 'Europe/Berlin' }
const BERLIN = '/api/v1/today?lat=52.52&lon=13.405'

const appWith = (options: Partial<AppOptions> = {}) => {
  const upstream = fakeUpstream()
  const app = createApp({ env: {}, fetch: upstream, now: () => NOW, ...options })
  return { app, upstream }
}
/** A request as Cloudflare hands it over: with its `cf` location. */
const fromCloudflare = (path: string, cf: Record<string, string> = BERLIN_CF, headers: Record<string, string> = {}) => Object.assign(new Request(`https://almanac.test${path}`, { headers }), { cf })
const problemOf = async (response: Response) => (await response.json()) as { code: string; detail: string; errors?: { path: string }[] }

describe('GET /api/v1/today', () => {
  it('describes Berlin at 14:32 on 10 November 2026', async () => {
    const { app } = appWith()
    const response = await app.request(BERLIN)
    expect(response.status).toBe(200)
    expect(response.headers.get('content-type')).toBe('application/hal+json')
    const text = await response.text()
    const body = JSON.parse(text) as Today
    expect(body).toMatchObject({
      now: NOW,
      refreshAfterS: 1800,
      place: { city: null, country: null, lat: 52.52, lon: 13.41, tz: 'Europe/Berlin', utcOffsetMin: 60, source: 'query', tzSource: 'coordinates', nextOffsetChange: { at: Date.parse('2027-03-28T01:00:00Z') / 1000, utcOffsetMin: 120 } },
      date: { gregorian: '2026-11-10', weekday: 'Tuesday', hijri: { day: 30, month: 'Jumada al-Ula', monthNumber: 5, year: 1448, calendar: 'umalqura' } },
      prayers: { method: 'mwl', asrRule: 'standard', highLatitudeRule: 'seventhOfTheNight', estimated: false, fajr: { time: '05:21' }, sunrise: { time: '07:19' }, maghrib: { time: '16:21' }, isha: { time: '18:13' }, next: { name: 'maghrib' } },
      sky: { moon: { name: 'waxingCrescent' } },
      weather: { tempC: 4.5, condition: 'cloud', windKmh: 8, isDay: true, observedAt: BERLIN_FORECAST.current.time },
      _links: { self: { href: 'http://localhost/api/v1/today?lat=52.52&lon=13.405' } },
    })
    expect(body.prayers.next.at).toBe(body.prayers.maghrib.at)
    expect(body.sky.sunset).toBe(body.prayers.maghrib.at)
    expect(body.prayers.tomorrowFajr.at).toBeGreaterThan(body.prayers.isha.at)
    expect(body.weather!.hourly.map((point) => point.hour)).toEqual([17, 20, 23, 2])
    expect(body.weather!.hourly[0]).toEqual({ at: 1794326400, hour: 17, tempC: 4.6, condition: 'cloud' })
    // An ESP32 parses this: keep it small, even with the production origin in the link
    expect(new TextEncoder().encode(text.replace('http://localhost', 'https://almanac.aaho.cloud')).length).toBeLessThan(2500)
  })

  it('locates the caller from request.cf with no parameters, and never echoes an address', async () => {
    const { app } = appWith()
    const response = await app.request(fromCloudflare('/api/v1/today', BERLIN_CF, { 'cf-connecting-ip': '203.0.113.77' }))
    const text = await response.text()
    expect(JSON.parse(text).place).toMatchObject({ city: 'Berlin', country: 'DE', lat: 52.52, lon: 13.41, tz: 'Europe/Berlin', source: 'ip', tzSource: 'ip' })
    expect(text).not.toContain('203.0.113.77')
  })

  it('without request.cf asks for lat and lon, unless DEV_PLACE names a place', async () => {
    const refused = await appWith().app.request('/api/v1/today')
    expect(refused.status).toBe(400)
    expect(refused.headers.get('content-type')).toBe('application/problem+json')
    const problem = await problemOf(refused)
    expect(problem).toMatchObject({ code: 'bad_request', errors: [{ path: 'lat' }, { path: 'lon' }] })
    expect(problem.detail).toMatch(/Pass lat and lon/)

    const dev = await appWith({ env: { DEV_PLACE: '30.04,31.24,Africa/Cairo,Cairo,EG' } }).app.request('/api/v1/today')
    expect(((await dev.json()) as Today).place).toMatchObject({ city: 'Cairo', country: 'EG', lat: 30.04, lon: 31.24, tz: 'Africa/Cairo', source: 'dev', tzSource: 'dev', nextOffsetChange: expect.anything() })
  })

  it('prefers request.cf to DEV_PLACE', async () => {
    const { app } = appWith({ env: { DEV_PLACE: '30.04,31.24,Africa/Cairo,Cairo,EG' } })
    expect(((await (await app.request(fromCloudflare('/api/v1/today'))).json()) as Today).place.city).toBe('Berlin')
  })

  it('still answers prayer times with weather null when the upstream is down or hangs', async () => {
    for (const failure of [{ down: true }, { hang: true }]) {
      const { app } = appWith({ fetch: fakeUpstream(failure), upstreamTimeoutMs: 30 })
      const response = await app.request(`${BERLIN}&tz=Europe/Berlin`)
      expect(response.status).toBe(200)
      const body = (await response.json()) as Today
      expect(body.weather).toBeNull()
      expect(body.place).toMatchObject({ tz: 'Europe/Berlin', tzSource: 'query' })
      expect(body.prayers.fajr.time).toBe('05:21')
    }
  })

  it('with the upstream down and no tz, assumes the caller’s zone, or says to pass tz', async () => {
    const { app } = appWith({ fetch: fakeUpstream({ down: true }) })
    const assumed = (await (await app.request(fromCloudflare(BERLIN))).json()) as Today
    expect(assumed).toMatchObject({ weather: null, place: { source: 'query', tz: 'Europe/Berlin', tzSource: 'ip' } })

    const refused = await app.request(BERLIN)
    expect(refused.status).toBe(503)
    expect(refused.headers.get('retry-after')).toBe('30')
    expect(await problemOf(refused)).toMatchObject({ code: 'upstream', detail: expect.stringMatching(/Pass tz/) })
  })

  it('remembers the zone of a coordinate past the weather cache', async () => {
    let now = NOW
    let down = false
    const upstream = fakeUpstream()
    const app = createApp({ env: {}, now: () => now, fetch: (url) => (down ? Promise.reject(new Error('down')) : upstream(url)) })
    expect((await app.request(BERLIN)).status).toBe(200)
    down = true
    now += 3600
    const later = (await (await app.request(BERLIN)).json()) as Today
    expect(later).toMatchObject({ weather: null, place: { tz: 'Europe/Berlin', tzSource: 'coordinates' } })
  })

  it('asks Open-Meteo once per rounded coordinate per 15 minutes', async () => {
    let now = NOW
    const upstream = fakeUpstream()
    const app = createApp({ env: {}, fetch: upstream, now: () => now, cache: memoryCache(() => now) })
    for (const query of ['lat=52.52&lon=13.405', 'lat=52.5204&lon=13.4099', 'lat=52.521&lon=13.41&method=egyptian']) expect((await app.request(`/api/v1/today?${query}`)).status).toBe(200)
    expect(upstream.calls).toHaveLength(1)
    expect(upstream.calls[0]).toContain('latitude=52.52&longitude=13.41&')
    await app.request('/api/v1/today?lat=48.86&lon=2.35')
    expect(upstream.calls).toHaveLength(2)
    now += 15 * 60 + 1
    await app.request(BERLIN)
    expect(upstream.calls).toHaveLength(3)
  })

  it('geocodes a city, and says so when there is none by that name', async () => {
    const { app, upstream } = appWith()
    const found = (await (await app.request('/api/v1/today?city=berlin')).json()) as Today
    expect(found.place).toMatchObject({ city: 'Berlin', country: 'DE', lat: 52.52, lon: 13.41, tz: 'Europe/Berlin', source: 'query', tzSource: 'coordinates' })
    await app.request('/api/v1/today?city=Berlin')
    expect(upstream.calls.filter((url) => url.includes('geocoding'))).toHaveLength(1)

    const missing = await app.request('/api/v1/today?city=Atlantis')
    expect(missing.status).toBe(404)
    expect((await problemOf(missing)).code).toBe('not_found')

    const down = await appWith({ fetch: fakeUpstream({ down: true }) }).app.request('/api/v1/today?city=Berlin')
    expect(down.status).toBe(503)
    expect((await problemOf(down)).code).toBe('upstream')
  })

  it('takes method, asr and tz overrides', async () => {
    const { app } = appWith()
    const mwl = (await (await app.request(BERLIN)).json()) as Today
    const other = (await (await app.request(`${BERLIN}&method=isna&asr=hanafi&tz=Asia/Kolkata`)).json()) as Today
    expect(other.prayers).toMatchObject({ method: 'isna', asrRule: 'hanafi' })
    expect(other.prayers.fajr.at).toBeGreaterThan(mwl.prayers.fajr.at)
    expect(other.prayers.asr.at).toBeGreaterThan(mwl.prayers.asr.at)
    expect(other.place).toMatchObject({ tz: 'Asia/Kolkata', utcOffsetMin: 330, tzSource: 'query', nextOffsetChange: null })
    expect(other.date.gregorian).toBe('2026-11-10')
    expect(other.prayers.dhuhr.time).not.toBe(mwl.prayers.dhuhr.time)
  })

  it('names tomorrow’s Fajr as next after Isha', async () => {
    const { app } = appWith({ now: () => Date.parse('2026-11-10T21:00:00Z') / 1000 })
    const body = (await (await app.request(`${BERLIN}&tz=Europe/Berlin`)).json()) as Today
    expect(body.prayers.next).toEqual({ name: 'fajr', at: body.prayers.tomorrowFajr.at })
  })

  it('answers in Tromsø in June and December, marked estimated, with no sunrise or sunset', async () => {
    for (const instant of ['2026-06-21T10:00:00Z', '2026-12-21T10:00:00Z']) {
      const { app } = appWith({ now: () => Date.parse(instant) / 1000 })
      const body = (await (await app.request('/api/v1/today?lat=69.65&lon=18.96&tz=Europe/Oslo')).json()) as Today
      expect(body.prayers.estimated, instant).toBe(true)
      expect(body.sky).toMatchObject({ sunrise: null, sunset: null })
      for (const name of ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'] as const) expect(body.prayers[name].time).toMatch(/^\d\d:\d\d$/)
    }
  })

  it('keeps every time on the local date where the zone sits across the date line from its meridian', async () => {
    for (const [query, tz] of [['lat=-13.83&lon=-171.77', 'Pacific/Apia'], ['lat=1.87&lon=-157.4', 'Pacific/Kiritimati'], ['lat=-14.28&lon=-170.7', 'Pacific/Pago_Pago'], ['lat=-36.85&lon=174.76', 'Pacific/Auckland']] as const) {
      // 14:00 on the local wall clock of 10 November
      const offsetMin = { 'Pacific/Apia': 780, 'Pacific/Kiritimati': 840, 'Pacific/Pago_Pago': -660, 'Pacific/Auckland': 780 }[tz]
      const { app } = appWith({ now: () => Date.parse('2026-11-10T14:00:00Z') / 1000 - offsetMin * 60 })
      const body = (await (await app.request(`/api/v1/today?${query}&tz=${tz}`)).json()) as Today
      const localDate = (at: number) => new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(at * 1000)
      expect(body.date.gregorian, tz).toBe('2026-11-10')
      for (const name of ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'] as const) expect(localDate(body.prayers[name].at), `${tz} ${name}`).toBe('2026-11-10')
      expect(body.prayers.next.name, tz).toBe('asr')
      expect(localDate(body.prayers.tomorrowFajr.at), tz).toBe('2026-11-11')
    }
  })

  it('folds place names to ASCII', async () => {
    const { app } = appWith()
    const body = (await (await app.request(fromCloudflare('/api/v1/today', { ...BERLIN_CF, city: 'Malmö' }))).json()) as Today
    expect(body.place.city).toBe('Malmo')
    expect(asciiName('São Paulo')).toBe('Sao Paulo')
    expect(asciiName('Tromsø')).toBe('Tromso')
    expect(asciiName('القاهرة')).toBeNull()
  })

  it('refuses half a coordinate, a city with coordinates, a bad zone, method or parameter', async () => {
    const { app } = appWith()
    for (const [query, path] of [['lat=52.52', 'lon'], ['lon=13.4', 'lat'], ['lat=52.52&lon=13.4&city=Berlin', 'city'], ['lat=52.52&lon=13.4&tz=Europe/Berlim', 'tz'], ['lat=152&lon=13.4', 'lat'], ['lat=abc&lon=13.4', 'lat'], ['method=nope', 'method'], ['asr=shafi', 'asr'], ['latitude=52.52', 'latitude']] as const) {
      const response = await app.request(`/api/v1/today?${query}`)
      expect(response.status, query).toBe(400)
      expect((await problemOf(response)).errors?.map((error) => error.path), query).toContain(path)
    }
  })
})

describe('the rate limit', () => {
  /** The binding's behaviour: a count per key, over the limit says no. */
  const limiter = () => {
    const counts = new Map<string, number>()
    return { counts, limit: async ({ key }: { key: string }) => ({ success: (counts.set(key, (counts.get(key) ?? 0) + 1).get(key) ?? 0) <= RATE_LIMIT.limit }) }
  }

  it('answers 429 with Retry-After past the limit, per address', async () => {
    const { app } = appWith()
    const RATE_LIMITER = limiter()
    const call = (address: string) => app.request(`${BERLIN}&tz=Europe/Berlin`, { headers: { 'cf-connecting-ip': address } }, { RATE_LIMITER })
    for (let n = 0; n < RATE_LIMIT.limit; n++) expect((await call('203.0.113.1')).status).toBe(200)
    const limited = await call('203.0.113.1')
    expect(limited.status).toBe(429)
    expect(limited.headers.get('retry-after')).toBe('60')
    expect(limited.headers.get('content-type')).toBe('application/problem+json')
    expect((await problemOf(limited)).code).toBe('too_many_requests')
    expect((await call('203.0.113.2')).status).toBe(200)
    expect([...RATE_LIMITER.counts.keys()]).toEqual(['203.0.113.1', '203.0.113.2'])
  })

  it('leaves health, the docs and the guide alone', async () => {
    const { app } = appWith()
    const RATE_LIMITER = { limit: async () => ({ success: false }) }
    for (const path of ['/api/health', '/openapi.json', '/llms.txt', '/api']) expect((await app.request(path, {}, { RATE_LIMITER })).status, path).toBe(200)
    expect((await app.request(BERLIN, {}, { RATE_LIMITER })).status).toBe(429)
    expect((await app.request('/mcp', { method: 'POST' }, { RATE_LIMITER })).status).toBe(429)
  })
})
