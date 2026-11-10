# Almanac

A desk display for the day (light, weather, prayer times) on 1-bit screens: an open API, ESP32 firmware and a browser
setup page in one repository. Human docs: `README.md` and `docs/`.

## Where things are

| Path | What | Its guide |
|---|---|---|
| `api/` | Cloudflare Worker: `GET /api/v1/today`, `GET /api/v1/devices`, MCP, the agent guide | [`api/AGENTS.md`](api/AGENTS.md) |
| `firmware/` | PlatformIO project: `lib/ink` renderer, panel drivers, the app, tools | [`firmware/AGENTS.md`](firmware/AGENTS.md) |
| `web/` | Static setup page: flasher, serial configurer, WebAssembly preview | below |
| `docs/` | Setup, architecture, adding a board or a screen, deploying | |
| `.agents/skills/` | Step-by-step skills for the two common jobs (`almanac-adding-a-board`, `almanac-adding-a-screen`) | |

Read the guide of the part you are changing before editing it. The three parts are independent projects: there is no
root package manager and no root build.

## Things that span parts

- **A board has one id** (`maker-board-name`) used in `firmware/platformio.ini` (env), its header (`BOARD_ID`),
  `firmware/tools/export_web.py`, `web/boards.json` and `api/src/features/devices/handlers.ts`. Change them together.
- **A board is published only after it has been seen drawing.** Until then: `"manifest": null` in `web/boards.json`
  and `firmware: 'planned'` in the API. Never mark a board ready because it compiles.
- **The API response is a contract** (`api/docs/device-contract.md`): fields are only added. The firmware parses it in
  `firmware/src/net.cpp`; a renamed field breaks boards already in use.
- **`web/ink.wasm` is built from `firmware/lib/ink`** (`firmware/tools/wasm/build.sh`) and committed. Rebuild it in
  the same change as any renderer edit, or the preview lies.
- **`web/firmware/` is git-ignored** and produced by `firmware/tools/export_web.py`. Deploying the page without
  running it first leaves Install with nothing to flash, or with a stale build.

## web/

No build step, no dependencies. `index.html`, `style.css`, `app.js` (controls, flasher wiring, settings form),
`preview.js` (loads `ink.wasm`, paints the canvas), `device.js` (Web Serial, JSON lines), `boards.json`.
`python3 -m http.server 8137` in `web/` serves it; `http://127.0.0.1:8137` is allowed by the API's CORS list.
The page holds the serial port while connected: reload it before flashing from the command line.

## Checks

| Part | Command |
|---|---|
| `api/` | `pnpm typecheck && pnpm test` |
| `firmware/` | `pio run` (all four envs), `./tools/render.sh` |
| `web/` | open it, console clean |

CI (`.github/workflows/ci.yml`) runs the first two rows on every push and pull request.

## Deploying

Both Workers pin the maintainer's `account_id` and routes in their `wrangler.jsonc`. Deploys are done by the
maintainer with a scoped `CLOUDFLARE_API_TOKEN`; do not deploy, and do not change those ids, unless asked.
Steps: `docs/deploy.md`.

## Conventions

Conventional Commits, one logical change each. Comments are one line saying what a thing does. Docs state what is
true now: a board that has not run on hardware is described as such.
