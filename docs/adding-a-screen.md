# Adding a screen

A screen is one `draw` function in `firmware/lib/ink/src/ink/` and one row in a table. It then exists on every board,
in the PNG renders and in the browser preview.

## 1. Draw it

Create `screen_<name>.cpp`:

```cpp
#include "ink/screens.h"

namespace ink {

void drawName(Canvas &c, const Model &m) {
  c.fill(0, 0, c.width(), c.height(), false);   // paper
  // ... lines, discs, text, read from m
}

}  // namespace ink
```

Rules the renderer depends on:

- **Take every size from the canvas.** Nothing may assume 400×300; the same function draws 800×480 and 480×480.
- **Read the model, never write it.** Check `hasWeather`, `hasRoom`, `hasSound` and `hasBattery` before using those
  parts: not every board has them, and the weather can be missing.
- **Only C headers.** No Arduino, no `new`, no `<vector>` or `<string>`. The file is compiled for a microcontroller,
  a desktop and WebAssembly.
- **Draw the battery** with `drawBattery(...)` so it looks the same on every screen.
- Text uses the baked fonts in `font.h`. A new font or size is added in `firmware/tools/fontgen.py`, never by editing
  `fonts.gen.cpp`, and only from an open-licensed font whose licence text sits in `firmware/tools/fonts/`.

## 2. Register it

In `screens.cpp`, add a row to `SCREENS` with its id, its title and whether it animates with the weather. Declare the
function in `screens.h`.

## 3. Look at it

```bash
cd firmware
./tools/render.sh          # add a line for your screen; PNGs land in docs/screens/
./tools/wasm/build.sh      # rebuilds ../web/ink.wasm so the setup page shows it
cd ../web && python3 -m http.server 8137
```

Check it at each panel size on the setup page, at night as well as by day, and with the weather missing. Include the
PNGs in the pull request.
