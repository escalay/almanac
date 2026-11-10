# Almanac firmware

Firmware and renderer for 1-bit desk displays that show the day: light, weather, room
climate and prayer times. Data comes from the almanac API (`../api`,
contract: `../api/docs/device-contract.md`); the clock and all drawing are local.

## Layout

| Path | What |
|---|---|
| `lib/ink/` | The renderer: 1-bit canvas, baked fonts, `Model`, screens. **Arduino-free C++**, no C++ standard library. |
| `lib/panel-st7305/` | Panel driver for the ST7305 reflective LCD. |
| `lib/panel-epaper/` | Black-and-white e-paper on the UC8179 command set (GDEY075T7 800x480, Waveshare 5.83" V2 648x480): full and in-place refresh, sleeps after each draw. |
| `lib/panel-waveshare-lcd4/` | The 480x480 ST7701 RGB panel of the Waveshare ESP32-S3-(Touch-)LCD-4, through Arduino_GFX and the board's CH32V003 helper. |
| `src/` | The app: `app.h` (the store), `net.cpp`, `room.cpp`, `console.cpp`, `main.cpp`. |
| `src/boards/` | One header per board: panel size and pace, pins (`-1` = none), CPU clock, `panelBegin` / `panelFlush`. |
| `tools/` | `fontgen.py`, `render.sh` (host PNGs), `wasm/build.sh`, `export_web.py`, `console.py`. |
| `../web/` | Static flasher + configurer; its preview runs `../web/ink.wasm`, built from `lib/ink`. |

## Boards

| Env | Hardware | State |
|---|---|---|
| `waveshare-esp32s3-rlcd-4-2` | ESP32-S3, ST7305 400x300 reflective LCD | runs on hardware, published on the setup page |
| `seeed-xiao-epaper-7-5` | XIAO ESP32-C3, GDEY075T7 800x480 e-paper | compiles; **never run on hardware** |
| `waveshare-epaper-5-83` | ESP32 driver board, 5.83" V2 648x480 e-paper | compiles; **never run on hardware** |
| `waveshare-esp32s3-touch-lcd-4` | ESP32-S3, ST7701 480x480 RGB LCD (V4 hardware) | compiles; **never run on hardware** |

A board is published (a manifest in `../web/boards.json`, `firmware: 'ready'` in the API's device catalog) only after
someone has seen it draw: build success proves nothing about a panel.

Each board header sets the panel's pace: `PANEL_FRAME_MS` (weather animation, 0 = none), `PANEL_REDRAW_MINUTES`
(the clock moves every N minutes) and `PANEL_MIN_REDRAW_MS` (other changes wait this long after a draw).

## Rules

1. `lib/ink` builds for three targets from one source: the boards, the host (`tools/render.sh`) and the
   browser (`tools/wasm/build.sh`). Keep it free of Arduino, heap allocation and `<vector>`-style headers.
2. Screens read `ink::Model` and never write it. They take their size from the canvas; nothing assumes 400x300.
3. Frames are row-major, 1 bit per pixel, MSB first, 1 = ink. Panel drivers convert from that.
4. A new board is an env in `platformio.ini`, a header in `src/boards/`, a driver in `lib/`, and an entry in
   `../web/boards.json` and `tools/export_web.py`, plus a `lib_ignore` of the other panel drivers (`board.h` names them all).
   A `boards.json` entry with `"manifest": null` is a board the screens are drawn for but that has no firmware yet:
   the page previews it and hides Install. Keep ids in step with the API's device catalog (`../api/src/features/devices`).
5. A new screen is a `draw` function in `lib/ink` plus one row in `SCREENS` (`screens.cpp`).
6. Fonts are generated: edit `tools/fontgen.py`, never `fonts.gen.cpp`. Only open-licensed fonts (licences in `tools/fonts/`).

## Commands

```bash
pio run -e waveshare-esp32s3-rlcd-4-2 -t upload      # build + flash (115200 only on S3 over native USB)
./tools/render.sh                                    # host render of every screen -> docs/screens/
./tools/wasm/build.sh                                # ../web/ink.wasm (zig via uvx)
python3 tools/export_web.py --version 1.2.3          # flasher parts + manifest -> ../web/firmware/ (published boards)
python3 tools/console.py '{"cmd":"status"}'          # needs pyserial; PlatformIO's own python has it
```

After changing `lib/ink`, run `render.sh` and look at the PNGs, then rebuild the wasm.

## Serial protocol (USB, 115200, one JSON object per line)

`status` · `wifi {ssid, pass}` · `config {screen, cycle, api, method, asr, lat, lon | place:"auto"}` ·
`fetch` · `demo {on, sky}` (`on:false` restarts). The Wi-Fi password is never sent back.

## Gotchas

- NVS must end at 0xe000 (PlatformIO writes `boot_app0.bin` there on every upload); the flasher uses four
  parts, not a merged image, so settings survive an install.
- The ST7305 packs 2 columns x 4 rows per byte, bottom row first; see `st7305Flush`.
- Wi-Fi is on only while fetching, so `status` usually reports `net: off`.
- The browser page holds the USB port while connected: reload it before `pio upload`.
- PSRAM stays disabled on the RLCD board: with it in the heap, I2S fails with "user context not in internal RAM".
- In `st7305_rlcd.cpp`, never add a pointer overload beside the array `command()`: it wins overload
  resolution and silently drops every parameter byte (the panel then ignores all frames).
- Sound is relative loudness (uncalibrated offset), sampled ~0.45 s every 15 s; the codec is off in between.
- No sleep between updates yet. A first attempt (light sleep when `Serial.isPlugged()` was false) slept while
  plugged in: USB dropped every second and the board looked frozen. Sleep needs a reliable external-power signal first.
- No charge-status pin: "charging" means a USB host is attached or the cell reads above 4.15 V.
- `panelFlush` blocks for the whole refresh on e-paper (about 0.5 s in place, several seconds full), and the setup
  page gives a reply 5 s: a command sent during a full refresh can time out once.
- E-paper sources: the XIAO driver follows Good Display's sample as Seeed ships it (the user's own unit ran its
  full and fast refresh; the in-place refresh path is untested). The 5.83" follows `waveshareteam/e-Paper`
  `Arduino/epd5in83_V2`, the LCD-4 `waveshareteam/ESP32-S3-Touch-LCD-4` `examples/arduino` (V4 hardware with the
  CH32V003 helper; earlier revisions used another expander and will not start).
- The LCD-4 env turns PSRAM on (its frame buffer needs it); nothing else on that board uses I2S.
- Not built yet: RTC chip, OTA, a measured battery-life figure.
