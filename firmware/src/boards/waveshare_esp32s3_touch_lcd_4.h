// Waveshare ESP32-S3-LCD-4 / ESP32-S3-Touch-LCD-4 (V4 hardware): 480x480 ST7701 RGB panel. One button: BOOT (GPIO0).
#pragma once
#include "waveshare_lcd4.h"

#define BOARD_ID "waveshare-esp32s3-touch-lcd-4"
constexpr int PANEL_WIDTH = WAVESHARE_LCD4_WIDTH;
constexpr int PANEL_HEIGHT = WAVESHARE_LCD4_HEIGHT;
constexpr uint32_t PANEL_FRAME_MS = 250;
constexpr int PANEL_REDRAW_MINUTES = 1;
constexpr uint32_t PANEL_MIN_REDRAW_MS = 0;
// The RGB panel is clocked by the CPU's peripherals: leave the clock alone.
constexpr int BOARD_CPU_MHZ = 0;

constexpr int PIN_BUTTON_NEXT = 0;
constexpr int PIN_BUTTON_REFRESH = -1;

inline bool panelStarted = false;
inline void panelBegin() { panelStarted = waveshareLcd4Begin(); }
inline bool panelFlush(const uint8_t *frame) {
  waveshareLcd4Flush(frame);
  return panelStarted;
}
