import { exports } from 'cloudflare:workers'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { RATE_LIMIT } from '../../src/app.js'
import { hasUmalqura, hijriOf } from '../../src/features/today/hijri.js'
import { prayersOn, TIMES } from '../../src/features/today/prayers.js'
import type { Today } from '../../src/features/today/routes.js'
import { clockTime, nextOffsetChange } from '../../src/features/today/zone.js'
import { BERLIN_FORECAST, fakeUpstream } from '../fixtures/open-meteo.js'

const BERLIN_CF = { city: 'Berlin', country: 'DE', latitude: '52.52000', longitude: '13.40500', timezone: 'Europe/Berlin' }
let address = 0
/** A call as the edge delivers it: its own client address (so tests don't share a rate window), optionally a location. */
const call = (path: string, { cf, ip = `198.51.100.${++address}` }: { cf?: Record<string, string>; ip?: string } = {}) =>
  exports.default.fetch(new Request(`https://almanac.test${path}`, { headers: { 'cf-connecting-ip': ip }, ...(cf ? { cf } : {}) } as RequestInit))

/** worker.ts fetches with the global `fetch`: serve Open-Meteo from the fixture, never the network. */
const stubUpstream = (options?: Parameters<typeof fakeUpstream>[0]) => {
  const upstream = fakeUpstream(options)
  vi.stubGlobal('fetch', (input: RequestInfo | URL) => upstream(String(input instanceof Request ? input.url : input)))
  return upstream
}
afterEach(() => vi.unstubAllGlobals())

// What workerd itself provides: the calendar data, the zone database, and adhan's arithmetic on its UTC clock
describe('the runtime', () => {
  it('has the Umm al-Qura calendar', () => {
    expect(new Intl.DateTimeFormat('en-u-ca-islamic-umalqura').resolvedOptions().calendar).toBe('islamic-umalqura')
    expect(hasUmalqura()).toBe(true)
    expect(hijriOf({ year: 2026, month: 11, day: 10 })).toEqual({ day: 30, month: 'Jumada al-Ula', monthNumber: 5, year: 1448, calendar: 'umalqura' })
    expect(hijriOf({ year: 2026, month: 2, day: 18 })).toMatchObject({ day: 1, month: 'Ramadan', year: 1447 })
  })

  it('knows daylight saving rules', () => {
    expect(nextOffsetChange('Europe/Berlin', Date.parse('2026-11-10T13:32:00Z') / 1000)).toEqual({ at: Date.parse('2027-03-28T01:00:00Z') / 1000, utcOffsetMin: 120 })
  })

  it('computes the Berlin prayer times, and Tromsø’s on a day without sunset', () => {
    const berlin = prayersOn({ lat: 52.52, lon: 13.405, method: 'mwl', asr: 'standard', date: { year: 2026, month: 11, day: 10 } })
    expect(TIMES.map((name) => clockTime('Europe/Berlin', berlin.times[name]))).toEqual(['05:21', '07:19', '11:51', '13:55', '16:21', '18:13'])
    const tromso = prayersOn({ lat: 69.65, lon: 18.96, method: 'mwl', asr: 'standard', date: { year: 2026, month: 6, day: 21 } })
    expect(tromso).toMatchObject({ estimated: true, sun: { rise: null, set: null } })
    expect(TIMES.every((name) => Number.isFinite(tromso.times[name]))).toBe(true)
  })
})

// worker.ts in workerd, with the real Cache API and rate-limit binding: what a deploy runs
describe('Almanac on Workers', () => {
  it('starts and serves the standard routes and the guide without a key', async () => {
    for (const path of ['/api/health', '/api', '/openapi.json', '/llms.txt', '/.well-known/api-catalog']) expect((await call(path)).status, path).toBe(200)
  })

  it('answers today for the caller’s place from request.cf', async () => {
    stubUpstream()
    const response = await call('/api/v1/today', { cf: BERLIN_CF })
    expect(response.status).toBe(200)
    expect(response.headers.get('content-type')).toBe('application/hal+json')
    const body = (await response.json()) as Today
    expect(body.place).toMatchObject({ city: 'Berlin', country: 'DE', lat: 52.52, lon: 13.41, tz: 'Europe/Berlin', source: 'ip', tzSource: 'ip' })
    expect(body.date.hijri.calendar).toBe('umalqura')
    expect(body.weather).toMatchObject({ tempC: 4.5, condition: 'cloud', observedAt: BERLIN_FORECAST.current.time })
    expect(Math.abs(body.now - Date.now() / 1000)).toBeLessThan(5)
  })

  it('keeps the forecast in the Cache API', async () => {
    const upstream = stubUpstream()
    for (let n = 0; n < 3; n++) expect((await call('/api/v1/today?lat=48.86&lon=2.35')).status).toBe(200)
    expect(upstream.calls).toHaveLength(1)
  })

  it('answers with weather null when Open-Meteo is down', async () => {
    stubUpstream({ down: true })
    const body = (await (await call('/api/v1/today?lat=35.68&lon=139.69&tz=Asia/Tokyo')).json()) as Today
    expect(body.weather).toBeNull()
    expect(body.prayers.fajr.time).toMatch(/^\d\d:\d\d$/)
  })

  it('asks for lat and lon when the request has no location', async () => {
    const response = await call('/api/v1/today')
    expect(response.status).toBe(400)
    expect(((await response.json()) as { code: string; detail: string }).detail).toMatch(/Pass lat and lon/)
  })

  it('limits calls per client address through the binding', async () => {
    stubUpstream()
    const statuses: number[] = []
    for (let n = 0; n < RATE_LIMIT.limit + 5; n++) statuses.push((await call('/api/v1/today?lat=52.52&lon=13.405&tz=Europe/Berlin', { ip: '203.0.113.200' })).status)
    expect(statuses.slice(0, RATE_LIMIT.limit).every((status) => status === 200)).toBe(true)
    expect(statuses.at(-1)).toBe(429)
    expect((await call('/api/v1/today?lat=52.52&lon=13.405&tz=Europe/Berlin', { ip: '203.0.113.201' })).status).toBe(200)
  })

  it('serves MCP: lists the tools and calls one through its route', async () => {
    stubUpstream()
    const rpc = (method: string, params: Record<string, unknown> = {}) =>
      exports.default.fetch('https://almanac.test/mcp', {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', 'mcp-protocol-version': '2026-07-28', 'mcp-method': method, ...(method === 'tools/call' ? { 'mcp-name': String(params.name) } : {}) },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params: { ...params, _meta: { 'io.modelcontextprotocol/protocolVersion': '2026-07-28', 'io.modelcontextprotocol/clientCapabilities': {} } } }),
      })
    const list = (await (await rpc('tools/list')).json()) as { result: { tools: { name: string }[] } }
    expect(list.result.tools.map((tool) => tool.name)).toEqual(['get_today', 'list_devices'])
    const called = (await (await rpc('tools/call', { name: 'get_today', arguments: { lat: 52.52, lon: 13.405, tz: 'Europe/Berlin' } })).json()) as { result: { isError?: boolean; structuredContent: Today } }
    expect(called.result.isError ?? false).toBe(false)
    expect(called.result.structuredContent.place.tz).toBe('Europe/Berlin')
  })
})
