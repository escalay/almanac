/**
 * Almanac: one keyless route that describes "today" at a place, for desk displays and agents. This file only wires:
 * the open auth, the per-address rate limit, the feature, the guide and MCP. The app keeps no state and no database.
 *
 * @example
 * const app = createApp({ env: {}, fetch: fakeFetch, cache: memoryCache(), now: () => 1794317520 })
 */
import { createRoute, z } from '@hono/zod-openapi'
import type { MiddlewareHandler } from 'hono'
import { FEATURES } from './features/index.js'
import { memoryCache, type CacheLike, type Outbound } from './features/today/upstream.js'
import { GUIDE_FILES } from './guide.gen.js'
import { createAgentApi, HAL_JSON, linksOf, LinksSchema, originOf, problemResponse, serveAiCatalog, serveGuide } from './kit/index.js'
import { inProcess, mcpServerFactory, mountMcp } from './kit/mcp/index.js'

export type Env = {
  /** The public host name, for MCP's Origin check. */
  PUBLIC_HOST?: string
  /** Local runs only, when a request carries no Cloudflare location: `lat,lon,zone[,city[,country]]`. */
  DEV_PLACE?: string
  /** The query string Waveshare's affiliate programme gave (`key=value`), added to the buy links of `/api/v1/devices`. */
  WAVESHARE_REFERRAL?: string
}

/** The Workers Rate Limiting binding: counts per key at the edge, in memory, and tells whether the call is within the limit. */
export type RateLimiter = { limit: (options: { key: string }) => Promise<{ success: boolean }> }

export const VERSION = '0.1.0'
export const TOOLS = FEATURES.flatMap((feature) => feature.tools)

/** Mirrors the `ratelimits` entry in wrangler.jsonc. */
export const RATE_LIMIT = { limit: 60, periodSeconds: 60 } as const

const UPSTREAM_TIMEOUT_MS = 4000

const INSTRUCTIONS = 'Almanac answers what today is at a place: local and Hijri date, prayer times, moon and weather. get_today: pass lat and lon (with tz when known) or city. list_devices: the desk displays that show it, with where to buy and set one up. The guide: /llms.txt.'

/**
 * At most `RATE_LIMIT.limit` calls a minute per client address. The address only keys the edge counter: it is not
 * stored, logged or sent anywhere else. Calls MCP makes in-process carry no binding and pass (their `/mcp` call was counted).
 */
const rateLimitByAddress: MiddlewareHandler = async (c, next) => {
  const limiter = (c.env as { RATE_LIMITER?: RateLimiter } | undefined)?.RATE_LIMITER
  if (!limiter) return next()
  const { success } = await limiter.limit({ key: c.req.header('cf-connecting-ip') ?? 'unknown' })
  const policy = `"address";q=${RATE_LIMIT.limit};w=${RATE_LIMIT.periodSeconds}`
  if (!success)
    return problemResponse(c, 'too_many_requests', {
      detail: `More than ${RATE_LIMIT.limit} calls in ${RATE_LIMIT.periodSeconds} seconds from this address. Wait ${RATE_LIMIT.periodSeconds} seconds; one call every refreshAfterS seconds is all a display needs.`,
      headers: { 'retry-after': String(RATE_LIMIT.periodSeconds), 'ratelimit-policy': policy },
    })
  await next()
  c.res.headers.set('ratelimit-policy', policy)
}

export type AppOptions = {
  env: Env
  /** Outbound HTTP (Open-Meteo); tests pass a fake. */
  fetch?: Outbound['fetch']
  /** Where upstream answers are kept: the Workers Cache API in `worker.ts`, memory otherwise. */
  cache?: CacheLike
  /** The clock, in Unix seconds. */
  now?: () => number
  upstreamTimeoutMs?: number
}

export const createApp = ({ env, fetch: outboundFetch = (url, init) => fetch(url, init), now = () => Date.now() / 1000, cache = memoryCache(now), upstreamTimeoutMs = UPSTREAM_TIMEOUT_MS }: AppOptions) => {
  const app = createAgentApi({
    title: 'Almanac',
    version: VERSION,
    description: [
      'What **today** is at a place, in one small JSON document: the time and zone, Gregorian and Hijri date, Muslim prayer times, sun and moon, and the weather. Made for ESP32 desk displays; agents use the same route.',
      '',
      '- **Start:** `GET /api/v1/today` (your own place, from your address) or `GET /api/v1/today?lat=52.52&lon=13.405&tz=Europe/Berlin`.',
      '- **The display:** `GET /api/v1/devices` lists the boards the firmware runs on, with where to buy and set one up.',
      '- **Auth:** none. No key is needed on any route; calls are limited per address.',
      '- **Agent guide:** [/llms.txt](/llms.txt). **MCP:** `/mcp`.',
    ].join('\n'),
    tags: FEATURES.map((feature) => feature.tag),
    // The setup page reads /api/v1/devices from the browser
    corsOrigins: ['https://almanac-setup.aaho.cloud', 'http://127.0.0.1:8137', 'http://localhost:8137'],
    // Keyless: every path is open, so no key is ever asked for
    auth: { realm: 'almanac', keys: new Map(), open: ['*'] },
  })
  app.use('/api/v1/*', rateLimitByAddress)
  app.use('/mcp', rateLimitByAddress)

  const context = { outbound: { fetch: outboundFetch, cache, timeoutMs: upstreamTimeoutMs }, now, devPlace: env.DEV_PLACE, referral: env.WAVESHARE_REFERRAL || undefined }
  for (const feature of FEATURES) feature.register(app, context)

  app.openapi(
    createRoute({
      method: 'get', path: '/api', operationId: 'getRoot', tags: ['Meta'], summary: 'Where to start', security: [],
      description: 'The resources of this API with their links, and where the guide and the contract are: start here and follow `_links`.',
      responses: { 200: { description: 'The links.', content: { [HAL_JSON]: { schema: z.object({ name: z.string(), version: z.string(), _links: LinksSchema }).openapi('Root', { description: 'The API’s resource and guide.' }) } } } },
    }),
    (c) => c.json({ name: 'Almanac', version: VERSION, _links: linksOf(originOf(c), { self: '/api', today: { path: '/api/v1/today', title: 'Today at the caller’s place, or at lat+lon or city' }, devices: { path: '/api/v1/devices', title: 'The desk displays that show it: buy and set up' }, guide: '/llms.txt', openapi: '/openapi.json' }) }, 200),
  )

  // guide/ as a module (`pnpm guide` writes it): Workers can't read a folder
  serveGuide(app, { files: GUIDE_FILES, vars: () => ({}), full: ['llms.txt', 'agents/*'] })
  const factory = mcpServerFactory({ info: { name: 'almanac', title: 'Almanac', version: VERSION }, instructions: INSTRUCTIONS, tools: TOOLS, callApi: inProcess(app) })
  mountMcp(app, { factory, allowedHostnames: [env.PUBLIC_HOST ?? 'localhost', 'localhost', '127.0.0.1'] })
  serveAiCatalog(app, { host: 'Almanac', apiTitle: 'Almanac', queries: { api: ['prayer times today in Berlin', 'what is the Hijri date today', 'when is Maghrib at these coordinates'], mcp: ['what time is Fajr tomorrow in Cairo', 'moon phase and weather today at a place'] } })
  return app
}
