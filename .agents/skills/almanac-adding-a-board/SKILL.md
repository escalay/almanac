---
name: almanac-adding-a-board
description: Use when porting the Almanac firmware to a new ESP32 board or panel, changing a board's pins or panel pace, or moving a board from "planned" to published. Covers the five places a board id lives and the rule that a board is published only after it has been seen drawing.
---

# Adding a board to Almanac

The full walkthrough is `docs/adding-a-board.md`. This is the order of work and the checks.

## Before writing code

1. Find the maker's own example for the panel (their GitHub, or the code they ship). Take the register sequence and
   pins from it; do not reconstruct them from a datasheet or from memory.
2. Note the chip (ESP32, S3, C3), flash size, whether USB is native or through a UART bridge, and which buttons exist.
3. Check whether an existing driver in `firmware/lib/panel-*` already speaks the panel's command set.

## The five places (one id, `maker-board-name`)

1. `firmware/lib/panel-<name>/` if the panel is new: `Begin`, and `Flush` returning false on failure.
2. `firmware/src/boards/<board>.h`, included from `firmware/src/board.h`.
3. An env in `firmware/platformio.ini`, with `lib_ignore` for the other panel drivers.
4. `firmware/tools/export_web.py` (`BOARDS`) and `web/boards.json` with `"manifest": null`.
5. `api/src/features/devices/handlers.ts` (`CATALOG`) with `firmware: 'planned'`.

## Rules

- Every wait on a BUSY or ready pin has a timeout.
- Buttons and optional parts a board lacks are `-1` or an absent `BOARD_HAS_*`, never a guessed pin.
- E-paper sets `PANEL_FRAME_MS = 0` and a `PANEL_MIN_REDRAW_MS` the maker allows.
- On the original ESP32 the bootloader offset is `0x1000` and there is no native USB: no `ARDUINO_USB_*` flags.

## Done means

- `pio run -e <env>` succeeds, and so do the other envs.
- `cd api && pnpm test` passes.
- The board is described everywhere as "builds, not yet run" until a person reports what the panel shows. Only then:
  set the manifest in `web/boards.json`, `firmware: 'ready'` in the API, and update the README and
  `firmware/AGENTS.md` tables, in one change.
