/**
 * Almanac on Cloudflare Workers. The app is built on the first request of each isolate (Workers allow no I/O or random
 * values at global scope) and kept for the next; upstream answers are kept in the Workers Cache API.
 */
import { createApp, type Env, type RateLimiter } from './app.js'
import type { CacheLike } from './features/today/upstream.js'

type Bindings = Env & { RATE_LIMITER?: RateLimiter }

// `caches.default` is Workers-only; the DOM lib's CacheStorage doesn't know it
const edge = () => (caches as unknown as { default: Cache }).default
const edgeCache: CacheLike = { match: (key) => edge().match(key), put: (key, response) => edge().put(key, response) }

let app: ReturnType<typeof createApp> | undefined

export default {
  fetch: (request, env, ctx) => (app ??= createApp({ env, cache: edgeCache })).fetch(request, env, ctx),
} satisfies ExportedHandler<Bindings>
