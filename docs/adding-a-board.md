# Adding a board

A board is five small things. Use an existing one as the pattern: `waveshare-esp32s3-rlcd-4-2` for a fast LCD,
`seeed-xiao-epaper-7-5` for e-paper.

## 1. A panel driver, if the panel is new

`firmware/lib/panel-<name>/src/`, with two functions:

```cpp
void <name>Begin(const <Name>Pins &pins);
bool <name>Flush(const uint8_t *frame);   // false when the panel did not take the frame
```

`frame` is row-major, 1 bit per pixel, most significant bit first, 1 = ink, with each row padded to a whole byte. The
driver converts from that to whatever the panel wants. Start from the maker's own example and keep its register
sequence; say in the pull request which example you followed.

Two things that have cost time here before:

- Never wait on a BUSY pin without a timeout. A wrong pin then looks like a dead board.
- An overload that takes a pointer next to one that takes an array will win and silently drop the parameters.

## 2. A board header

`firmware/src/boards/<board>.h`:

```cpp
#define BOARD_ID "maker-board-name"          // the same id everywhere below
constexpr int PANEL_WIDTH = 800;
constexpr int PANEL_HEIGHT = 480;
constexpr uint32_t PANEL_FRAME_MS = 0;       // moving weather; 0 = never (e-paper)
constexpr int PANEL_REDRAW_MINUTES = 1;      // the clock moves every N minutes
constexpr uint32_t PANEL_MIN_REDRAW_MS = 15000;  // other changes wait this long after a draw
constexpr int BOARD_CPU_MHZ = 80;            // 0 = leave the clock alone
constexpr int PIN_BUTTON_NEXT = 9;           // -1 = the board has none
constexpr int PIN_BUTTON_REFRESH = -1;

inline void panelBegin() { ... }
inline bool panelFlush(const uint8_t *frame) { ... }
```

Optional parts are switched on with `BOARD_HAS_SHTC3`, `BOARD_HAS_ES7210` and `BOARD_HAS_BATTERY` plus their pins;
see the RLCD header. Add the header to `firmware/src/board.h`.

## 3. A build environment

In `firmware/platformio.ini`: the PlatformIO board, flash size and partition table, a `-DBOARD_<NAME>` flag, and a
`lib_ignore` listing the other panel drivers (`board.h` names them all, and the library finder does not read `#if`).
On 4 MB chips use `min_spiffs.csv`; on 16 MB use `partitions_ota.csv`. Either way the settings region must end at
`0xe000`.

## 4. The web flasher

- `firmware/tools/export_web.py`: add the env to `BOARDS` with its chip family, bootloader offset (`0x1000` on the
  original ESP32, `0x0` on S3 and C3) and app slot size.
- `web/boards.json`: add the entry with `"manifest": null`.

## 5. The API's catalogue

`api/src/features/devices/handlers.ts`: a row in `CATALOG` with the same id, the maker's product page and
`firmware: 'planned'`.

## Publishing it

A board is published only after someone has seen it draw. Then, in one change: set its `manifest` in
`web/boards.json` to `firmware/<id>/manifest.json`, set `firmware: 'ready'` in the API catalogue, and move its row in
the README and in `firmware/AGENTS.md`. Put the photo in the pull request.

## Check

```bash
cd firmware
pio run -e <env>                 # builds
pio run -e <env> -t upload       # flashes
python3 tools/console.py '{"cmd":"status"}'   # the board answers with its id and panel size
```
