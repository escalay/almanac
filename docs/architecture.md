# Architecture

```
                    every 30 min
  ┌────────────┐   GET /api/v1/today   ┌──────────────────────────┐
  │   board    │ ────────────────────▶ │  api/  Cloudflare Worker  │──▶ Open-Meteo (weather)
  │ firmware/  │ ◀──────────────────── │  place · dates · prayers  │
  └─────┬──────┘      ~1.4 KB JSON     └──────────────────────────┘
        │ USB serial, JSON lines
  ┌─────┴──────┐
  │   web/     │  flash · configure · preview (the renderer as WebAssembly)
  └────────────┘
```

## The split

**The API knows the day; the device knows the minute.** Prayer times, the Hijri date, the moon and the weather are
computed or fetched in the API, where libraries, time zone data and updates are cheap. The device sets its clock from
the answer's `now` and `place.utcOffsetMin`, then counts minutes on its own until the next fetch. If the network is
gone the screen keeps the right time and the last known day.

**The device sends nothing about itself.** It calls one public route. The API finds the caller's city from the
connection (Cloudflare's `request.cf`), so a new board shows the right city without being told. The address keys an
in-memory rate counter and is not stored or logged.

## The renderer

`firmware/lib/ink` draws every screen into a 1-bit frame: row-major, most significant bit first, 1 = ink. It uses
only C headers: no Arduino, no heap, no C++ standard library. That restriction is what lets one source build three
ways:

| Target | Built by | Used for |
|---|---|---|
| The boards | PlatformIO | the real thing |
| Your computer | `firmware/tools/render.sh` (clang++) | PNGs of every screen in `firmware/docs/screens/`, in CI too |
| The browser | `firmware/tools/wasm/build.sh` (zig → `wasm32-wasi`) | the setup page's live preview, `web/ink.wasm` |

A screen takes its size from the canvas, so the same `draw` function serves 400×300, 648×480, 800×480 and 480×480.
Screens read an `ink::Model` (clock, day, prayers, weather, room, battery) and never write it.

## The firmware app

`firmware/src` is small and has one store, `App` (`app.h`). Each module pumps one input and marks the store dirty
when something shown has changed:

| Module | Does |
|---|---|
| `net.cpp` | joins Wi-Fi only to fetch, parses the answer into the model, turns Wi-Fi off |
| `room.cpp` | room temperature and humidity, the day's history, battery (boards that have them) |
| `sound.cpp` | a short microphone sample every 15 s, as relative loudness (boards that have one) |
| `console.cpp` | the USB serial protocol the setup page speaks |
| `main.cpp` | draws when the minute changes or the store is dirty, at the pace the panel allows |

A board is one header in `src/boards/` that names its panel driver, pins and pace:

- `PANEL_FRAME_MS`: how often moving weather is redrawn (0 on e-paper).
- `PANEL_REDRAW_MINUTES`: the clock moves every N minutes (1 on LCDs, 3 on e-paper that only does full refreshes).
- `PANEL_MIN_REDRAW_MS`: how long other changes wait after a draw.

Panel drivers live in `firmware/lib/panel-*` and take the ink frame as it is.

## The API

One Worker, no database, no secrets. `api/src/features/today` computes the answer; `api/src/features/devices` lists
the boards. The surrounding kit (`api/src/kit`) provides OpenAPI, HAL links, problem+json errors, the plain-text guide
and the MCP server. Details and invariants: [`api/AGENTS.md`](../api/AGENTS.md). The response contract devices are
written against: [`api/docs/device-contract.md`](../api/docs/device-contract.md).

## The setup page

Static files, no build step. It flashes with ESP Web Tools from `web/firmware/<board>/manifest.json` (produced by
`firmware/tools/export_web.py`, not committed), talks to the board over Web Serial, and renders the preview by calling
the same C++ through `web/ink.wasm`. `web/boards.json` lists the boards; an entry with `"manifest": null` is a board
that can be previewed but has no published firmware.
