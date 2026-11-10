// Seeed Studio XIAO 7.5" ePaper Panel: XIAO ESP32-C3 driving a GDEY075T7 800x480 e-paper. One button: BOOT (GPIO9).
#pragma once
#include <Arduino.h>

#include "epaper_uc8179.h"

#define BOARD_ID "seeed-xiao-epaper-7-5"
constexpr int PANEL_WIDTH = 800;
constexpr int PANEL_HEIGHT = 480;
// E-paper: no animation, and changes other than the minute wait their turn.
constexpr uint32_t PANEL_FRAME_MS = 0;
constexpr int PANEL_REDRAW_MINUTES = 1;
constexpr uint32_t PANEL_MIN_REDRAW_MS = 15000;
constexpr int BOARD_CPU_MHZ = 80;

constexpr int PIN_BUTTON_NEXT = 9;
constexpr int PIN_BUTTON_REFRESH = -1;

inline void panelBegin() {
  epaperBegin({.width = PANEL_WIDTH, .height = PANEL_HEIGHT, .sck = SCK, .mosi = MOSI, .cs = D1, .dc = D3, .rst = D0, .busy = D2, .boosterSoftStart = true, .partial = true});
}
inline bool panelFlush(const uint8_t *frame) { return epaperFlush(frame); }
