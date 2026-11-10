/**
 * Prints `GET /api/v1/today` for Berlin as production would send it, with the clock pinned and the weather fetched
 * live: the example in docs/device-contract.md. The body goes to stdout, its status and size to stderr.
 *
 * @example
 * pnpm example                              # 2026-11-10 14:32 in Berlin
 * pnpm example 2026-06-21T12:00:00+02:00    # another instant
 */
import { createApp } from '../src/app.js'

const instant = process.argv[2] ?? '2026-11-10T14:32:00+01:00'
const app = createApp({ env: {}, now: () => Date.parse(instant) / 1000 })
const response = await app.request('/api/v1/today?lat=52.52&lon=13.405', { headers: { 'x-forwarded-proto': 'https', 'x-forwarded-host': 'almanac.aaho.cloud' } })
const body = await response.text()
console.log(JSON.stringify(JSON.parse(body), null, 2))
console.error(`${response.status} ${response.headers.get('content-type')}, ${new TextEncoder().encode(body).length} bytes as sent (minified)`)
