# Almanac

One keyless HTTP route, `GET /api/v1/today`, that describes today at a place (clock and zone, Gregorian and Hijri
date, Muslim prayer times, sun and moon, weather) in one small JSON document for ESP32 desk displays and agents. Built
on [agent-api-kit](https://github.com/AbdallahAHO/agent-api-kit) v1.7.0, Cloudflare Workers only, no database.

**The contract devices are written against is [docs/device-contract.md](docs/device-contract.md).** A change to the
response is a change to that file and to firmware; fields are only ever added (`/api/v1` is a promise).

## Commands

`pnpm install` · `pnpm test` · `pnpm typecheck` · `pnpm guide` (after editing `guide/`)

- `pnpm dev`: the Worker on `http://localhost:8790` (bound to every interface, so a device on the LAN reaches it).
  `request.cf` is the dev machine's real location; `.dev.vars` (copy `.dev.vars.example`) only adds `DEV_PLACE`.
- `pnpm example [instant]`: the Berlin answer with the clock pinned and live weather, as production would send it.
  Rerun it and update `docs/device-contract.md` when the response shape changes.
- `pnpm run deploy` (not `pnpm deploy`, pnpm's own command), with a scoped `CLOUDFLARE_API_TOKEN`. See "Deployment".

## Layout

| Path | What |
|---|---|
| `src/worker.ts`, `wrangler.jsonc` | Workers entry: builds the app once per isolate with the Cache API; the rate-limit binding |
| `src/app.ts` | the wiring only: open auth, the per-address rate limit, the feature, `/api`, the guide, MCP |
| `src/features/today/` | the one feature: `routes.ts` (contract and schemas) · `handlers.ts` (place → zone → answer) · `tools.ts` (MCP) · `index.ts` |
| `…/today/prayers.ts` | adhan: methods, the high-latitude rule, the polar fallback |
| `…/today/zone.ts`, `hijri.ts`, `moon.ts` | Intl zones and the next offset change; Umm al-Qura with a tabular fallback; the moon series |
| `…/today/place.ts`, `upstream.ts`, `weather.ts` | where the caller is; Open-Meteo with timeout and cache; forecast → the response's `weather` |
| `src/features/devices/` | `GET /api/v1/devices`: the boards the firmware runs on, each with a buy link (plus `WAVESHARE_REFERRAL` when set, then `affiliate: true`) and the setup page. A new board is a row in `CATALOG` in `handlers.ts` with the same id as `../web/boards.json`; `firmware: 'planned'` until its firmware is published |
| `src/kit/` | the copied kit (`core`, `guide`, `mcp`, `testing`), owned by this app; each module's `README.md` has its rules |
| `guide/`, `src/guide.gen.ts` | the agent guide templates and the module `pnpm guide` writes from them (a test fails when it is stale) |
| `test/` | `today.test.ts` (the route), `api.test.ts` (the kit's checks, MCP), `workers/` (the same inside workerd), `fixtures/` |

## Invariants

- **Prayer times, dates, sun and moon never depend on an upstream.** Only `weather`, a city lookup and the zone of
  bare coordinates do; a failed forecast is `weather: null` with a 200.
- **The client address is never stored, logged or forwarded.** It keys the rate-limit binding and nothing else.
  Keep `invocation_logs` off (they record URLs with coordinates), and keep addresses and queries out of `console.*`
  and out of cache keys (which hold a rounded coordinate or a city name).
- **Nothing reaches the network in tests.** `createApp({ fetch, cache, now })` takes fakes; the workerd tests stub the
  global `fetch`. Tests give each call its own `cf-connecting-ip`, or they share one rate window.
- **adhan reads the day from the Date's local getters**: `prayersOn` builds it from local components so the result is
  the same in any runtime zone (workerd is UTC, a laptop is not).
- **adhan places a day by longitude**, which is a day off where the zone sits across the date line from its
  meridian (Samoa, Kiritimati): `prayersOnLocalDate` takes the neighbouring day whose Dhuhr is on the local date.
- Place names are folded to ASCII (`asciiName`): device fonts have no diacritics.
- Calls MCP makes in-process carry no `request.cf` and no bindings: the tool needs a place, and only the outer
  `/mcp` call is rate-limited.
- Nothing runs at global scope that Workers refuse there (random values, I/O, timers).

## Decisions

- **Polar days.** When the sun does not rise or set (or adhan's times come out unordered, as they do near the poles),
  `prayersOn` steps the latitude towards the equator in 0.5° until the six times are finite and in order, and marks
  the result `estimated`. adhan's own `AqrabBalad` does the same idea but returned NaN and out-of-order times in a
  latitude sweep, so it is not used. `sky.sunrise`/`sunset` stay the real ones, `null` when they do not happen.
- **High-latitude rule.** adhan's `HighLatitudeRule.recommended` only tests northern latitudes; `highLatitudeRuleFor`
  uses `|lat| > 48`. adhan applies the rule as a cap on every night, not only when twilight never ends, so far
  north it also moves winter Fajr and Isha towards sunrise and sunset.
- **Instants are Unix seconds**, against the kit's ISO 8601 rule, because a microcontroller sets its clock and
  schedules from integers. `date.gregorian` is ISO.
- **Rate limit: the Workers Rate Limiting binding** (60 a minute per address), not the kit's `rateLimit`, whose
  shared state on Workers needs D1. Its counters live in memory at each edge location, so the limit is per location
  and approximate, which is enough for an abuse guard.
- **Zone of bare coordinates** comes from the forecast (`timezone=auto`), remembered 30 days per coordinate; with the
  upstream down and nothing remembered, the caller's own zone is assumed and flagged `tzSource: "ip"`.

## Left out, and why

| Kit part | Why not here |
|---|---|
| `db`, D1, migrations | the API stores nothing |
| API keys, Access, `oauth` | the route is public and read-only; the kit's auth runs with every path open |
| A2A | one stateless lookup: MCP and plain HTTP cover it |
| `boards`, `pagination`, `vectors`, `web` | no collections, no lists, no search, no pages |
| a skill folder in the guide | one call is the whole task; `guide/llms.txt` is the playbook |
| ETags (`snapshotEtag`) | the answer carries `now` and changes every second |
| Node runtime (`server.ts`) | the place comes from `request.cf`, which only Cloudflare provides |

## Deployment

Live at `https://almanac.aaho.cloud` as the Worker `almanac-api` (`wrangler.jsonc`: the maintainer's `account_id`,
a custom-domain route, `PUBLIC_HOST`). Deploys are the maintainer's; running your own copy is in `../docs/deploy.md`.
After a deploy, check on the real edge what tests cannot: that the Cache API keeps the forecast
(`weather.observedAt` repeats across two calls 5 minutes apart) and that the rate limit answers 429.
