# Third-party material

Almanac's own code is MIT licensed (see [LICENSE](LICENSE)). It ships or builds on the following.

## Fonts (SIL Open Font License 1.1)

Baked into the firmware and the browser preview as 1-bit glyph tables by `firmware/tools/fontgen.py`. The font files
and their licence texts are in `firmware/tools/fonts/`.

| Font | Used for |
|---|---|
| Barlow Condensed, Barlow Semi Condensed | the clock and large values |
| Source Serif 4 | dates, prayer names and body text |
| Silkscreen | small labels |
| Departure Mono | monospaced values; also served to the setup page as a web font |

## Libraries

| Library | Licence | Where |
|---|---|---|
| [adhan](https://github.com/batoulapps/adhan-js) | MIT | prayer times in the API |
| [Hono](https://hono.dev), [Zod](https://zod.dev), [@hono/zod-openapi](https://github.com/honojs/middleware) | MIT | the API |
| [agent-api-kit](https://github.com/AbdallahAHO/agent-api-kit) | MIT | copied into `api/src/kit/` |
| [ArduinoJson](https://arduinojson.org) | MIT | firmware |
| [GFX Library for Arduino](https://github.com/moononournation/Arduino_GFX) | BSD | the 4" RGB LCD driver |
| [ESP Web Tools](https://esphome.github.io/esp-web-tools/) | Apache-2.0 | the browser flasher, loaded from a CDN |
| [arduino-esp32](https://github.com/espressif/arduino-esp32) via [pioarduino](https://github.com/pioarduino/platform-espressif32) | LGPL-2.1 / Apache-2.0 | firmware platform |

## Reference code

The panel drivers are written for this project. Their register sequences and pin assignments follow the makers'
published examples:

- ST7305 reflective LCD and ESP32-S3-RLCD-4.2 wiring: [waveshareteam/ESP32-S3-RLCD-4.2](https://github.com/waveshareteam/ESP32-S3-RLCD-4.2)
- GDEY075T7 e-paper: Good Display's sample driver as distributed by Seeed Studio for the XIAO 7.5" ePaper Panel
- 5.83" e-paper: [waveshareteam/e-Paper](https://github.com/waveshareteam/e-Paper) (`Arduino/epd5in83_V2`)
- ESP32-S3-Touch-LCD-4: [waveshareteam/ESP32-S3-Touch-LCD-4](https://github.com/waveshareteam/ESP32-S3-Touch-LCD-4) (`examples/arduino`)
- ES7210 microphone ADC register setup: Espressif's `es7210` component

## Data

Weather comes from [Open-Meteo](https://open-meteo.com) (CC BY 4.0) at request time; none of it is stored here.
