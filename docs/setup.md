# Setting up a board

Everything happens on the setup page, <https://almanac-setup.aaho.cloud>, in Chrome or Edge on a computer (it needs
Web Serial, which Safari and Firefox do not have).

## Install

1. Plug the board in over USB with a data cable.
2. Choose the board and press **Install firmware**, then pick its serial port.
3. Leave the erase box unticked when updating: Wi-Fi and settings are kept.

If the board does not show up as a port, put it in download mode. On the Waveshare ESP32-S3-RLCD-4.2, which has no
reset button: hold **BOOT**, tap **PWR**, keep holding BOOT for about three seconds, then release.

## Configure

Press **Connect to the board**. The page shows what the board reports and lets you set:

| Setting | Meaning |
|---|---|
| Wi-Fi name and password | 2.4 GHz only. The password is stored on the board and never sent back. |
| Location | "Find me by network" lets the API place the board from its address. "Pin a place" sends coordinates instead. |
| Prayer method, Asr rule | The calculation method and the Asr shadow rule the API uses. |
| Screen, cycle | Which screen to show, and whether to rotate through them. |

The board joins Wi-Fi only while it fetches, every 30 minutes, so its network state usually reads "off".

## Buttons

| Board | Buttons |
|---|---|
| Waveshare ESP32-S3-RLCD-4.2 | **KEY**: next screen. **BOOT**: fetch now. |
| Boards with only BOOT | **BOOT**: next screen. |

## The serial protocol

The page speaks one JSON object per line at 115200 baud, and so can you
(`python3 firmware/tools/console.py '{"cmd":"status"}'`):

| Command | Does |
|---|---|
| `{"cmd":"status"}` | firmware version, board id, panel size, screens, settings (without the password), clock, network and room state |
| `{"cmd":"wifi","ssid":"…","pass":"…"}` | stores Wi-Fi and fetches |
| `{"cmd":"config", …}` | any of `screen`, `cycle` (seconds, 0 = off), `api`, `method`, `asr`, and either `lat` + `lon` or `"place":"auto"` |
| `{"cmd":"fetch"}` | fetches today again now |
| `{"cmd":"demo","on":true,"sky":3}` | shows a sample day without the network; `"on":false` restarts the board |

Every reply is one JSON line with `"ok": true` or `"ok": false` and an `error`.

## When something is off

- **"Set me up" stays on screen**: no Wi-Fi is stored. Connect and enter it.
- **"One moment" with an error line**: the board could not join Wi-Fi or reach the API; the line says which.
- **The city is wrong**: networks are sometimes placed in a neighbouring city. Pin the place.
- **Prayer times differ from your mosque's timetable**: choose the method it uses; at high latitudes see
  "Concepts" in the API guide (<https://almanac.aaho.cloud/agents/concepts.md>).
- **"The panel did not respond."** in the status: the panel is not connected, or the board header has the wrong pins.
