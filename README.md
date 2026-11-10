# Almanac

A desk display for the day: its light, its weather and its prayer times, drawn in ink on a 1-bit screen.

<p>
  <img src="firmware/docs/screens/window-day.png" width="400" alt="The window screen: a landscape with the sun, the clock, the date and the day's prayer times">
  <img src="firmware/docs/screens/barograph.png" width="400" alt="The barograph screen: room temperature, humidity and sound traced over a day">
</p>

Almanac is three parts in one repository:

| Part | What it is |
|---|---|
| [`api/`](api) | A small open HTTP API on Cloudflare Workers. `GET /api/v1/today` answers what today is at a place: clock and time zone, Gregorian and Hijri date, the five prayer times, sun, moon and weather. No key. |
| [`firmware/`](firmware) | ESP32 firmware that fetches that document every 30 minutes and draws it. The renderer (`lib/ink`) is plain C++ with no Arduino in it, so the same code draws on the board, on your computer and in the browser. |
| [`web/`](web) | A static setup page: install the firmware from the browser, set Wi-Fi and options over USB, and preview every screen at every panel size. |

Live: the API at <https://almanac.aaho.cloud/api> and the setup page at <https://almanac-setup.aaho.cloud>.

## Get one running

1. Get a supported board (below).
2. Open <https://almanac-setup.aaho.cloud> in Chrome or Edge on a computer and plug the board in over USB.
3. Press **Install firmware**, then **Connect to the board** and enter your Wi-Fi.

The board finds its own city from its network address; you can pin a place and choose a prayer calculation method on
the same page. More in [docs/setup.md](docs/setup.md).

## Boards

| Board | Panel | State |
|---|---|---|
| [Waveshare ESP32-S3-RLCD-4.2](https://www.waveshare.com/esp32-s3-rlcd-4.2.htm) | 4.2" reflective LCD, 400×300 | **Works.** Published on the setup page. Room temperature, humidity, sound level and battery. |
| [Seeed Studio XIAO 7.5" ePaper Panel](https://www.seeedstudio.com/XIAO-7-5-ePaper-Panel-p-6416.html) | 7.5" e-paper, 800×480 | Builds; not yet run on hardware |
| [Waveshare 5.83" e-Paper](https://www.waveshare.com/5.83inch-e-paper.htm) + [ESP32 driver board](https://www.waveshare.com/e-paper-esp32-driver-board.htm) | 5.83" e-paper, 648×480 | Builds; not yet run on hardware |
| [Waveshare ESP32-S3-Touch-LCD-4](https://www.waveshare.com/esp32-s3-touch-lcd-4.htm) | 4" colour LCD, 480×480 | Builds; not yet run on hardware |

A board moves to "works" when someone has seen it draw. If you own one of the untested boards, a photo in an issue is
the most useful contribution there is. Porting another board: [docs/adding-a-board.md](docs/adding-a-board.md).

## The API in one call

```bash
curl 'https://almanac.aaho.cloud/api/v1/today?lat=52.52&lon=13.405&tz=Europe/Berlin'
```

With no parameters the place is the caller's own. Every field is described in
[api/docs/device-contract.md](api/docs/device-contract.md) and in the live
[OpenAPI document](https://almanac.aaho.cloud/openapi.json); there is also an MCP server at `/mcp` and a plain-text
guide at [/llms.txt](https://almanac.aaho.cloud/llms.txt). Limit: 60 calls a minute per address.

## Develop

```bash
# API: Node 22+, pnpm
cd api && pnpm install && pnpm test && pnpm dev          # http://localhost:8790

# Firmware: PlatformIO
cd firmware && pio run -e waveshare-esp32s3-rlcd-4-2     # add -t upload to flash
./tools/render.sh                                        # every screen as PNG, no board needed

# Setup page
cd web && python3 -m http.server 8137                    # http://127.0.0.1:8137
```

- [docs/architecture.md](docs/architecture.md): how the parts fit and why the renderer is separate
- [docs/adding-a-board.md](docs/adding-a-board.md) and [docs/adding-a-screen.md](docs/adding-a-screen.md)
- [docs/deploy.md](docs/deploy.md): running your own API and setup page
- [CONTRIBUTING.md](CONTRIBUTING.md)

## Licence

MIT, see [LICENSE](LICENSE). Fonts and other third-party material: [NOTICE.md](NOTICE.md).
