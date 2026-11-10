// Waveshare 5.83" e-Paper V2 (648x480, black and white) on Waveshare's e-Paper ESP32 Driver Board. One button: BOOT (GPIO0).
#pragma once
#include <Arduino.h>

#include "epaper_uc8179.h"

#define BOARD_ID "waveshare-epaper-5-83"
constexpr int PANEL_WIDTH = 648;
constexpr int PANEL_HEIGHT = 480;
// Full refreshes only (they flash), and Waveshare asks for at least 180 s between them: the clock moves every 3 minutes.
constexpr uint32_t PANEL_FRAME_MS = 0;
constexpr int PANEL_REDRAW_MINUTES = 3;
constexpr uint32_t PANEL_MIN_REDRAW_MS = 180000;
constexpr int BOARD_CPU_MHZ = 80;

constexpr int PIN_BUTTON_NEXT = 0;
constexpr int PIN_BUTTON_REFRESH = -1;

inline void panelBegin() {
  epaperBegin({.width = PANEL_WIDTH, .height = PANEL_HEIGHT, .sck = 13, .mosi = 14, .cs = 15, .dc = 27, .rst = 26, .busy = 25, .boosterSoftStart = false, .partial = false});
}
inline bool panelFlush(const uint8_t *frame) { return epaperFlush(frame); }
